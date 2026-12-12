// =====================================================================
// UHP — process-document (Supabase Edge Function, runs on the server)
//
// Reads ONE uploaded document with AI and saves a DRAFT extraction that
// the user must review and confirm in the app. It never confirms data
// itself and never diagnoses.
//
// Safety & privacy:
//  * The AI key lives only here, as the secret ANTHROPIC_API_KEY.
//  * Every database/storage call uses the CALLER's own session, so
//    Row-Level Security applies: a user can only process their own files.
//  * Refuses unless the user switched on "AI document reading" consent.
//  * Daily limit per user to control cost and abuse.
//  * Never logs document contents or health data.
//
// The AI provider sits behind a small interface (DocumentAIProvider) so a
// different provider can be added later without touching the app.
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const CONSENT_VERSION = 'v1';
const DAILY_LIMIT = 25;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // AI image limit
const MAX_PDF_BYTES = 20 * 1024 * 1024;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------
// Extraction shape (what the AI must return)
// ---------------------------------------------------------------------
type Medicine = {
  name: string;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
};
type LabResult = {
  test_name: string;
  value: string;
  unit: string | null;
  reference_range: string | null;
  ref_low: number | null;
  ref_high: number | null;
  flag: 'low' | 'normal' | 'high' | 'abnormal' | 'unknown';
};
type Extraction = {
  document_type: 'prescription' | 'lab_report' | 'imaging' | 'consultation' | 'other' | 'unreadable';
  title: string;
  document_date: string | null;
  patient_name: string | null;
  provider_name: string | null;
  doctor_name: string | null;
  department: string | null;
  medicines: Medicine[];
  follow_up_date: string | null;
  lab_results: LabResult[];
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
};

const nullableString = { type: ['string', 'null'] };

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    document_type: { type: 'string', enum: ['prescription', 'lab_report', 'imaging', 'consultation', 'other', 'unreadable'] },
    title: { type: 'string', description: 'Short name for the document, e.g. "Complete blood count" or "Prescription – Dr. Rao". Max 80 characters.' },
    document_date: { ...nullableString, description: 'Date printed on the document as YYYY-MM-DD, or null if not clearly visible.' },
    patient_name: nullableString,
    provider_name: { ...nullableString, description: 'Hospital, clinic or laboratory name.' },
    doctor_name: nullableString,
    department: nullableString,
    medicines: {
      type: 'array',
      description: 'Only for prescriptions. Each medicine exactly as written. Empty array otherwise.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          strength: { ...nullableString, description: 'e.g. 500 mg' },
          dosage: { ...nullableString, description: 'e.g. 1 tablet' },
          frequency: { ...nullableString, description: 'e.g. twice daily, 1-0-1, after food' },
          duration: { ...nullableString, description: 'e.g. 5 days' },
          instructions: nullableString,
        },
        required: ['name', 'strength', 'dosage', 'frequency', 'duration', 'instructions'],
      },
    },
    follow_up_date: { ...nullableString, description: 'YYYY-MM-DD if a follow-up date is written.' },
    lab_results: {
      type: 'array',
      description: 'Only for lab reports. Each test result row. Empty array otherwise.',
      items: {
        type: 'object',
        properties: {
          test_name: { type: 'string' },
          value: { type: 'string', description: 'Result exactly as printed, e.g. "13.2" or "Positive".' },
          unit: nullableString,
          reference_range: { ...nullableString, description: 'Reference range exactly as printed.' },
          ref_low: { type: ['number', 'null'] },
          ref_high: { type: ['number', 'null'] },
          flag: {
            type: 'string',
            enum: ['low', 'normal', 'high', 'abnormal', 'unknown'],
            description: 'Use the flag PRINTED on the report (H/L/*). If none is printed, compare the value to the printed range; if unclear use "unknown".',
          },
        },
        required: ['test_name', 'value', 'unit', 'reference_range', 'ref_low', 'ref_high', 'flag'],
      },
    },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'], description: 'How clearly you could read the document overall.' },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short notes about anything unclear, cut off, handwritten and hard to read, or possibly wrong.',
    },
  },
  required: [
    'document_type', 'title', 'document_date', 'patient_name', 'provider_name', 'doctor_name', 'department',
    'medicines', 'follow_up_date', 'lab_results', 'confidence', 'warnings',
  ],
};

const SYSTEM_PROMPT = `You read photos and PDFs of personal medical documents (Indian and international prescriptions, lab reports, scan reports, discharge summaries) and copy their information into a structured form.

Rules:
- Copy ONLY what is visibly written. Never guess, infer or complete a value. If a field is not clearly readable, use null and add a warning.
- Medicine names must be copied exactly as written (brand or generic). If handwriting makes a medicine name uncertain, still include your best reading but add a warning naming that medicine.
- Do not add medicines, tests, diagnoses or advice that are not on the document.
- Do not interpret results medically and do not diagnose.
- Dates must be YYYY-MM-DD. Indian documents usually write dates as DD/MM/YYYY.
- If the image is not a medical document or cannot be read, set document_type to "unreadable", explain in warnings, and leave lists empty.
- Always call the record_extraction tool exactly once.`;

// ---------------------------------------------------------------------
// Provider interface + Anthropic (Claude) implementation
// ---------------------------------------------------------------------
interface DocumentAIProvider {
  name: string;
  model: string;
  extract(input: { mimeType: string; base64: string }): Promise<Extraction>;
}

function anthropicProvider(): DocumentAIProvider {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('missing_ai_key');
  const model = Deno.env.get('AI_MODEL') ?? 'claude-sonnet-5-5';

  return {
    name: 'anthropic',
    model,
    async extract({ mimeType, base64 }) {
      const fileBlock =
        mimeType === 'application/pdf'
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64 } }
          : { type: 'image', source: { type: 'base64', media_type: mimeType, data: base64 } };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 120_000);
      let res: Response;
      try {
        res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model,
            // Newer models think before answering; thinking counts toward this limit.
            max_tokens: 16000,
            system: SYSTEM_PROMPT,
            tools: [
              {
                name: 'record_extraction',
                description: 'Record the information read from the medical document.',
                input_schema: EXTRACTION_SCHEMA,
              },
            ],
            // "auto" works with every model (forced tool use is not allowed when a
            // model always thinks). The prompt tells Claude to always use the tool.
            tool_choice: { type: 'auto' },
            messages: [
              {
                role: 'user',
                content: [fileBlock, { type: 'text', text: 'Read this medical document and record its information.' }],
              },
            ],
          }),
        });
      } finally {
        clearTimeout(timer);
      }

      if (!res.ok) {
        // Log the status and the provider's error type/message. These describe
        // the problem only (e.g. "image exceeds 5 MB") — never document content.
        let errType = '';
        let errMsg = '';
        try {
          const errBody = await res.json();
          errType = String(errBody?.error?.type ?? '');
          errMsg = String(errBody?.error?.message ?? '').slice(0, 300);
        } catch {
          // ignore
        }
        console.error('ai_provider_error', res.status, errType, errMsg);
        if (res.status === 400 && /exceed|too large|size/i.test(errMsg)) throw new Error('ai_image_too_large');
        if (res.status === 404 || (res.status === 400 && /model:|not_found|unknown model/i.test(errMsg))) throw new Error('ai_model_invalid');
        if (res.status === 400 && /credit|balance|billing/i.test(errMsg)) throw new Error('ai_billing');
        if (res.status === 401) throw new Error('ai_key_invalid');
        if (res.status === 402 || res.status === 403) throw new Error('ai_billing');
        if (res.status === 429 || res.status === 529) throw new Error('ai_busy');
        throw new Error('ai_failed');
      }

      const data = await res.json();
      const block = (data.content ?? []).find(
        (c: { type: string; name?: string }) => c.type === 'tool_use' && c.name === 'record_extraction',
      );
      if (!block?.input) {
        console.error('ai_no_tool_use', data.stop_reason ?? '');
        throw new Error('ai_failed');
      }
      return block.input as Extraction;
    },
  };
}

function getProvider(): DocumentAIProvider {
  const which = Deno.env.get('AI_PROVIDER') ?? 'anthropic';
  if (which === 'anthropic') return anthropicProvider();
  throw new Error('unknown_provider');
}

// ---------------------------------------------------------------------
// Clean-up of the AI output (defensive: trim sizes, fix types)
// ---------------------------------------------------------------------
const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isoDate = (v: unknown): string | null => {
  const s = str(v, 10);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

function sanitize(e: Extraction): Extraction {
  const types = ['prescription', 'lab_report', 'imaging', 'consultation', 'other', 'unreadable'] as const;
  const flags = ['low', 'normal', 'high', 'abnormal', 'unknown'] as const;
  return {
    document_type: types.includes(e.document_type) ? e.document_type : 'other',
    title: str(e.title, 80) ?? 'Medical document',
    document_date: isoDate(e.document_date),
    patient_name: str(e.patient_name, 120),
    provider_name: str(e.provider_name, 200),
    doctor_name: str(e.doctor_name, 200),
    department: str(e.department, 100),
    medicines: (Array.isArray(e.medicines) ? e.medicines : []).slice(0, 40).flatMap((m) => {
      const name = str(m?.name, 200);
      return name
        ? [{
            name,
            strength: str(m.strength, 100),
            dosage: str(m.dosage, 200),
            frequency: str(m.frequency, 200),
            duration: str(m.duration, 100),
            instructions: str(m.instructions, 500),
          }]
        : [];
    }),
    follow_up_date: isoDate(e.follow_up_date),
    lab_results: (Array.isArray(e.lab_results) ? e.lab_results : []).slice(0, 150).flatMap((r) => {
      const test_name = str(r?.test_name, 200);
      const value = str(r?.value, 100);
      return test_name && value
        ? [{
            test_name,
            value,
            unit: str(r.unit, 50),
            reference_range: str(r.reference_range, 100),
            ref_low: num(r.ref_low),
            ref_high: num(r.ref_high),
            flag: flags.includes(r.flag) ? r.flag : 'unknown',
          }]
        : [];
    }),
    confidence: ['high', 'medium', 'low'].includes(e.confidence) ? e.confidence : 'low',
    warnings: (Array.isArray(e.warnings) ? e.warnings : []).map((w) => str(w, 300)).filter(Boolean).slice(0, 20) as string[],
  };
}

// ---------------------------------------------------------------------
// Request handler
// ---------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  // Public project key: from the runtime, or the one the app itself sends.
  const anonKey =
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? req.headers.get('apikey');
  if (!supabaseUrl || !anonKey) return reply(500, { error: 'server_misconfigured', message: 'UHP is not set up correctly yet.' });

  // Client that acts AS the signed-in user (RLS applies to every call)
  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: userError } = await db.auth.getUser(token);
  if (userError || !userData?.user) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });
  const userId = userData.user.id;

  let documentId = '';
  try {
    const body = await req.json();
    documentId = typeof body?.document_id === 'string' ? body.document_id : '';
  } catch {
    // fall through
  }
  if (!/^[0-9a-f-]{36}$/i.test(documentId)) return reply(400, { error: 'bad_request', message: 'No document was given.' });

  // 1. Consent
  const { data: consent } = await db
    .from('consents')
    .select('granted')
    .eq('consent_type', 'ai_processing')
    .eq('version', CONSENT_VERSION)
    .maybeSingle();
  if (!consent?.granted) {
    return reply(403, {
      error: 'consent_required',
      message: 'AI document reading is switched off. You can turn it on in Profile → Privacy and consent.',
    });
  }

  // 2. Daily limit
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await db.from('ai_extractions').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return reply(429, { error: 'daily_limit', message: `You can scan up to ${DAILY_LIMIT} documents a day. Please try again tomorrow.` });
  }

  // 3. The document (RLS: only the caller's own)
  const { data: doc } = await db
    .from('documents')
    .select('id, user_id, storage_path, mime_type')
    .eq('id', documentId)
    .maybeSingle();
  if (!doc || doc.user_id !== userId) return reply(404, { error: 'not_found', message: 'This record was not found.' });
  if (doc.mime_type === 'image/heic') {
    return reply(415, {
      error: 'unsupported_format',
      message: 'This photo is in HEIC format, which the scanner cannot read yet. Please retake it with the camera button in UHP.',
    });
  }

  // 4. Download the file (storage policies: only the caller's own folder)
  const { data: blob, error: dlError } = await db.storage.from('documents').download(doc.storage_path);
  if (dlError || !blob) return reply(404, { error: 'file_missing', message: 'The file for this record could not be found.' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const limit = doc.mime_type === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (bytes.byteLength > limit) {
    return reply(413, { error: 'too_large', message: 'This file is too large to scan. Please retake the photo or use a smaller PDF.' });
  }

  // 5. Ask the AI
  let extraction: Extraction;
  let provider: DocumentAIProvider;
  try {
    provider = getProvider();
    extraction = sanitize(await provider.extract({ mimeType: doc.mime_type, base64: encodeBase64(bytes) }));
  } catch (e) {
    const code = e instanceof Error ? e.message : 'ai_failed';
    console.error('extract_failed', code);
    const messages: Record<string, string> = {
      missing_ai_key: 'The AI scanner is not set up yet (no AI key).',
      ai_key_invalid: 'The AI scanner key is not valid. Please check the key in Supabase.',
      ai_billing: 'The AI scanner account has no credit left.',
      ai_busy: 'The AI service is busy. Please try again in a minute.',
      ai_image_too_large: 'This photo is too large for the scanner. Please retake it from a little further away, or upload a PDF.',
      ai_model_invalid: 'The AI scanner is set up with an unavailable model. Please let the app admin know.',
    };
    return reply(502, { error: code, message: messages[code] ?? 'The document could not be read. Please try again.' });
  }

  // 6. Save the DRAFT for the user to review
  const { data: saved, error: saveError } = await db
    .from('ai_extractions')
    .insert({ document_id: doc.id, provider: provider.name, model: provider.model, result: extraction })
    .select('id')
    .single();
  if (saveError || !saved) {
    console.error('save_failed', saveError?.code);
    return reply(500, { error: 'save_failed', message: 'The scan worked but could not be saved. Please try again.' });
  }
  await db.from('documents').update({ status: 'needs_review' }).eq('id', doc.id);

  return reply(200, { extraction_id: saved.id, result: extraction });
});
