// =====================================================================
// UHP — classify-previews (Supabase Edge Function)
//
// Looks at SMALL previews of the user's photos (sent in batches of up to
// 20) and says which ones look like medical documents and what kind.
// Previews are processed in memory and immediately discarded — nothing
// is stored, and nothing about the images is logged.
//
//  * Uses the caller's session (RLS) and requires the "gallery_scan" consent.
//  * Daily cap per user (DAILY_PREVIEW_LIMIT) to control cost.
//  * Model: CLASSIFY_MODEL secret, default claude-haiku-4-5 (fast, low cost).
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const CONSENT_VERSION = 'v1';
const MAX_ITEMS = 20;
const MAX_PREVIEW_CHARS = 400_000; // ~300 KB per preview (base64)
const DAILY_PREVIEW_LIMIT = 3000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const CATEGORIES = [
  'prescription', 'lab_report', 'imaging', 'consultation', 'medical_bill', 'insurance', 'other_medical', 'not_medical',
] as const;
type Category = (typeof CATEGORIES)[number];
type Classification = { id: string; category: Category; label: string; confidence: 'high' | 'medium' | 'low' };

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The image id given just before the image.' },
          category: {
            type: 'string',
            enum: CATEGORIES,
            description:
              'prescription, lab_report (blood/urine/any test results), imaging (X-ray/MRI/CT/ultrasound film or report), consultation (discharge summary, doctor notes, referral), medical_bill (hospital/pharmacy bill), insurance (health insurance card/claim), other_medical (vaccination card, medicine strip/box, medical certificate), not_medical (everything else: people, places, chats, food, memes, other documents).',
          },
          label: {
            type: 'string',
            description: 'Short generic label, max 40 characters, e.g. "Blood test report" or "Pharmacy bill". Never include names, numbers or other personal details.',
          },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['id', 'category', 'label', 'confidence'],
      },
    },
  },
  required: ['items'],
};

const SYSTEM = `You sort photos from a person's phone gallery. For each image, decide whether it shows a medical or health document (or a screenshot of one, including a WhatsApp chat that mainly shows a medical document or result) and which kind.
Be conservative: if an image is not clearly medical, use "not_medical". Do not describe people or private details. Call the record_classifications tool once with one entry per image id.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? req.headers.get('apikey');
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!supabaseUrl || !anonKey || !apiKey) return reply(500, { error: 'server_misconfigured', message: 'The scanner is not set up yet.' });

  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData } = await db.auth.getUser(authHeader.slice(7));
  if (!userData?.user) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  // Input
  let items: { id: string; base64: string }[] = [];
  try {
    const body = await req.json();
    items = Array.isArray(body?.items) ? body.items : [];
  } catch {
    // fall through
  }
  items = items
    .filter((i) => typeof i?.id === 'string' && i.id.length <= 120 && typeof i?.base64 === 'string' && i.base64.length > 100)
    .slice(0, MAX_ITEMS);
  if (!items.length) return reply(400, { error: 'bad_request', message: 'No previews were sent.' });
  if (items.some((i) => i.base64.length > MAX_PREVIEW_CHARS)) return reply(413, { error: 'too_large', message: 'A preview was too large.' });

  // Consent
  const { data: consent } = await db
    .from('consents')
    .select('granted')
    .eq('consent_type', 'gallery_scan')
    .eq('version', CONSENT_VERSION)
    .maybeSingle();
  if (!consent?.granted) {
    return reply(403, { error: 'consent_required', message: 'Gallery scanning is switched off. Turn it on to continue.' });
  }

  // Daily cap
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data: usage } = await db.from('ai_usage').select('units').eq('kind', 'preview_classify').gte('created_at', since);
  const used = (usage ?? []).reduce((sum: number, r: { units: number }) => sum + r.units, 0);
  if (used + items.length > DAILY_PREVIEW_LIMIT) {
    return reply(429, { error: 'daily_limit', message: `Daily scan limit reached (${DAILY_PREVIEW_LIMIT} photos). Please continue tomorrow.` });
  }

  // Build one message: "Image id: X" then the image, for each preview
  const content: unknown[] = [];
  for (const i of items) {
    content.push({ type: 'text', text: `Image id: ${i.id}` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: i.base64 } });
  }
  content.push({ type: 'text', text: 'Classify every image above.' });

  const model = Deno.env.get('CLASSIFY_MODEL') ?? 'claude-haiku-4-5';
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        max_tokens: 8000,
        system: SYSTEM,
        tools: [{ name: 'record_classifications', description: 'Record the category of each image.', input_schema: SCHEMA }],
        tool_choice: { type: 'auto' },
        messages: [{ role: 'user', content }],
      }),
    });
  } catch {
    return reply(502, { error: 'ai_unreachable', message: 'The AI service could not be reached. Please try again.' });
  }

  if (!res.ok) {
    let msg = '';
    try {
      msg = String((await res.json())?.error?.message ?? '').slice(0, 300);
    } catch {
      // ignore
    }
    console.error('classify_provider_error', res.status, msg); // describes the problem only, never the images
    const friendly = res.status === 429 || res.status === 529 ? 'The AI service is busy. Please try again in a minute.' : 'The previews could not be checked. Please try again.';
    return reply(502, { error: 'ai_failed', message: friendly });
  }

  const data = await res.json();
  const block = (data.content ?? []).find((c: { type: string; name?: string }) => c.type === 'tool_use' && c.name === 'record_classifications');
  const raw: unknown[] = Array.isArray(block?.input?.items) ? block.input.items : [];

  const ids = new Set(items.map((i) => i.id));
  const results: Classification[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const id = typeof r?.id === 'string' ? r.id : '';
    if (!ids.has(id)) continue;
    const category = CATEGORIES.includes(r.category as Category) ? (r.category as Category) : 'not_medical';
    const label = typeof r.label === 'string' ? r.label.trim().slice(0, 40) : '';
    const confidence = r.confidence === 'high' || r.confidence === 'medium' ? r.confidence : 'low';
    results.push({ id, category, label: label || 'Medical document', confidence });
  }

  await db.from('ai_usage').insert({ kind: 'preview_classify', units: items.length });

  return reply(200, { results });
});
