// =====================================================================
// UHP — health-explain (Supabase Edge Function)
//
// Two jobs, both only for the signed-in user's own, already-checked data:
//  * mode "lab":     explain one lab test in plain language, using every
//                    confirmed result the user has for that test.
//  * mode "summary": turn the user's computed insight facts (numbers the
//                    app worked out from their own entries) into a short,
//                    friendly summary with questions for their doctor.
//
// Safety:
//  * Requires the "AI document reading" consent (ai_processing).
//  * Never diagnoses, never changes treatment, never reassures about an
//    out-of-range result — and the server enforces that last rule itself.
//  * Daily limit per user. Health content is never logged.
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const CONSENT_VERSION = 'v1';
const DAILY_LIMIT = 40;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const SAFETY_RULES = `
You help a person understand their OWN health information inside the UHP app.
Rules you must always follow:
- Use only the data given to you. Never invent results, dates or history.
- Quote values exactly as given, with their units and the laboratory's own reference range.
- Do NOT diagnose. Never say or imply the person has a disease or condition.
- Do NOT suggest starting, stopping or changing any medicine or dose.
- Do NOT reassure about a result that is outside its reference range or flagged high/low/abnormal.
  Never write "nothing to worry about", "perfectly fine", "normal for you" or similar for such results.
- If results use different units, say so and do not compare the numbers directly.
- General educational information is allowed, but keep it general ("this test is often used to check…").
- Encourage discussing results with a qualified doctor.
- Write in clear, kind, plain English (reading age about 12). Short sentences. No jargon without a simple explanation.
- Always answer by calling the provided tool exactly once.`;

const LAB_TOOL = {
  name: 'record_lab_explanation',
  description: 'Record the plain-language explanation of one lab test.',
  input_schema: {
    type: 'object',
    properties: {
      what_it_measures: { type: 'string', description: 'General information: what this test measures and why it is commonly checked. 1-3 sentences.' },
      your_result: { type: 'string', description: 'What the latest result says, quoting the value, unit and date exactly. 1-2 sentences.' },
      reference_range: { type: 'string', description: "What the lab's reference range is and what being inside/above/below it means in general. 1-3 sentences. If no range was given, say so." },
      comparison: { type: ['string', 'null'], description: 'How the latest result compares with earlier results (direction and amount, with dates). null if there is only one result.' },
      plain_summary: { type: 'string', description: 'A short plain-language summary. 2-4 sentences.' },
      questions_for_doctor: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'Helpful questions the person could ask their doctor.' },
      attention: { type: 'string', enum: ['routine', 'discuss_with_doctor', 'contact_doctor_soon'], description: 'routine = in range and stable; discuss_with_doctor = outside range or changing; contact_doctor_soon = far outside range.' },
      attention_reason: { type: 'string', description: 'One sentence explaining the attention level.' },
    },
    required: ['what_it_measures', 'your_result', 'reference_range', 'comparison', 'plain_summary', 'questions_for_doctor', 'attention', 'attention_reason'],
  },
};

const SUMMARY_TOOL = {
  name: 'record_summary',
  description: "Record a short, friendly summary of the person's recent health facts.",
  input_schema: {
    type: 'object',
    properties: {
      points: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 6, description: 'Short plain-language points, each one sentence, based only on the facts.' },
      encouragement: { type: 'string', description: 'One gentle, non-judgemental sentence about keeping up their tracking.' },
      questions_for_doctor: { type: 'array', items: { type: 'string' }, maxItems: 4 },
      attention: { type: 'string', enum: ['routine', 'discuss_with_doctor', 'contact_doctor_soon'] },
      attention_reason: { type: 'string' },
    },
    required: ['points', 'encouragement', 'questions_for_doctor', 'attention', 'attention_reason'],
  },
};

type AiResult = { input: Record<string, unknown>; model: string };

async function callClaude(tool: typeof LAB_TOOL | typeof SUMMARY_TOOL, userText: string): Promise<AiResult> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('missing_ai_key');
  const model = Deno.env.get('INSIGHTS_MODEL') ?? Deno.env.get('AI_MODEL') ?? 'claude-sonnet-5-5';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        max_tokens: 8000,
        system: SAFETY_RULES,
        tools: [tool],
        tool_choice: { type: 'auto' },
        messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }],
      }),
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let errMsg = '';
    let errType = '';
    try {
      const b = await res.json();
      errType = String(b?.error?.type ?? '');
      errMsg = String(b?.error?.message ?? '').slice(0, 300);
    } catch {
      // ignore
    }
    console.error('ai_provider_error', res.status, errType, errMsg);
    if (res.status === 404 || (res.status === 400 && /model:|not_found|unknown model/i.test(errMsg))) throw new Error('ai_model_invalid');
    if (res.status === 400 && /credit|balance|billing/i.test(errMsg)) throw new Error('ai_billing');
    if (res.status === 401) throw new Error('ai_key_invalid');
    if (res.status === 402 || res.status === 403) throw new Error('ai_billing');
    if (res.status === 429 || res.status === 529) throw new Error('ai_busy');
    throw new Error('ai_failed');
  }
  const data = await res.json();
  const block = (data.content ?? []).find((c: { type: string; name?: string }) => c.type === 'tool_use' && c.name === tool.name);
  if (!block?.input) {
    console.error('ai_no_tool_use', data.stop_reason ?? '');
    throw new Error('ai_failed');
  }
  return { input: block.input as Record<string, unknown>, model };
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, max: number, n: number) =>
  (Array.isArray(v) ? v : []).map((x) => str(x, max)).filter(Boolean).slice(0, n);
const ATTENTION = ['routine', 'discuss_with_doctor', 'contact_doctor_soon'];
const rank = (a: string) => Math.max(0, ATTENTION.indexOf(a));

const MESSAGES: Record<string, string> = {
  missing_ai_key: 'AI insights are not set up yet. Please let the app admin know.',
  ai_key_invalid: 'AI insights are not set up correctly. Please let the app admin know.',
  ai_billing: 'AI insights are paused right now. Please try again later.',
  ai_model_invalid: 'AI insights are set up with an unavailable model. Please let the app admin know.',
  ai_busy: 'The AI service is busy. Please try again in a minute.',
  ai_failed: 'The explanation could not be created. Please try again.',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? req.headers.get('apikey');
  if (!supabaseUrl || !anonKey) return reply(500, { error: 'server_misconfigured', message: 'UHP is not set up correctly yet.' });

  // Acts AS the signed-in user: Row-Level Security applies to every query.
  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await db.auth.getUser(authHeader.slice('Bearer '.length));
  if (userError || !userData?.user) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });
  const userId = userData.user.id;

  let body: { mode?: string; test_name?: string; facts?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // handled below
  }
  const mode = body.mode === 'lab' || body.mode === 'summary' ? body.mode : null;
  if (!mode) return reply(400, { error: 'bad_request', message: 'Unknown request.' });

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
      message: 'AI features are switched off. You can turn on "AI document reading" in Profile → Privacy and consent.',
    });
  }

  // 2. Daily limit
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .in('kind', ['lab_explain', 'summary'])
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return reply(429, { error: 'limit', message: "You've reached today's limit for AI explanations. Please try again tomorrow." });
  }

  try {
    if (mode === 'lab') {
      const testName = str(body.test_name, 200);
      if (!testName) return reply(400, { error: 'bad_request', message: 'No test was given.' });

      const { data: rows, error } = await db
        .from('lab_results')
        .select('id, test_name, value_text, value_num, unit, ref_text, ref_low, ref_high, flag, result_date, created_at')
        .ilike('test_name', testName.replace(/[%_\\]/g, (c) => `\\${c}`))
        .order('result_date', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: true })
        .limit(20);
      if (error) throw error;
      if (!rows?.length) return reply(404, { error: 'not_found', message: 'No checked results were found for this test.' });

      const { data: profile } = await db.from('profiles').select('date_of_birth, gender').eq('id', userId).maybeSingle();
      let age: number | null = null;
      if (profile?.date_of_birth) {
        const dob = new Date(profile.date_of_birth);
        age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 86_400_000));
      }

      const latest = rows[rows.length - 1];
      const facts = {
        test: latest.test_name,
        person: { age, gender: profile?.gender && profile.gender !== 'prefer_not' ? profile.gender : null },
        results_oldest_first: rows.map((r) => ({
          date: r.result_date ?? 'date not recorded',
          value: r.value_text,
          unit: r.unit,
          lab_reference_range: r.ref_text,
          flag_printed_on_report: r.flag && r.flag !== 'unknown' ? r.flag : null,
        })),
      };

      const ai = await callClaude(
        LAB_TOOL,
        `Explain this lab test for the person, using only these confirmed results:\n${JSON.stringify(facts, null, 2)}`,
      );

      const i = ai.input;
      let attention = ATTENTION.includes(String(i.attention)) ? String(i.attention) : 'discuss_with_doctor';
      // Server-side safety net: an out-of-range latest result is never "routine".
      const outOfRange =
        ['high', 'low', 'abnormal'].includes(String(latest.flag)) ||
        (latest.value_num !== null && latest.ref_high !== null && Number(latest.value_num) > Number(latest.ref_high)) ||
        (latest.value_num !== null && latest.ref_low !== null && Number(latest.value_num) < Number(latest.ref_low));
      if (outOfRange && rank(attention) < 1) attention = 'discuss_with_doctor';

      const content = {
        what_it_measures: str(i.what_it_measures, 800),
        your_result: str(i.your_result, 600),
        reference_range: str(i.reference_range, 800),
        comparison: rows.length > 1 ? str(i.comparison, 800) || null : null,
        plain_summary: str(i.plain_summary, 1000),
        questions_for_doctor: strList(i.questions_for_doctor, 300, 5),
        attention,
        attention_reason: str(i.attention_reason, 400),
        out_of_range: outOfRange,
      };

      await db.from('ai_usage').insert({ kind: 'lab_explain', units: 1 });
      await db.from('lab_explanations').upsert(
        {
          test_key: latest.test_name.toLowerCase(),
          latest_result_id: latest.id,
          result_count: rows.length,
          content,
          model: ai.model,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,test_key' },
      );
      return reply(200, { explanation: content, model: ai.model, result_count: rows.length });
    }

    // mode === 'summary'
    const facts = strList(body.facts, 300, 40);
    if (!facts.length) return reply(400, { error: 'bad_request', message: 'There is not enough information to summarise yet.' });
    const ai = await callClaude(
      SUMMARY_TOOL,
      'These facts were calculated by the UHP app from the person\'s own entries. Summarise them kindly for the person. ' +
        'Do not add facts that are not listed.\n- ' +
        facts.join('\n- '),
    );
    const i = ai.input;
    const summary = {
      points: strList(i.points, 300, 6),
      encouragement: str(i.encouragement, 300),
      questions_for_doctor: strList(i.questions_for_doctor, 300, 4),
      attention: ATTENTION.includes(String(i.attention)) ? String(i.attention) : 'routine',
      attention_reason: str(i.attention_reason, 400),
    };
    // Safety net: if any lab result is outside its range, the summary is never "routine".
    if (summary.attention === 'routine' && facts.some((f) => f.includes('outside the lab range'))) {
      summary.attention = 'discuss_with_doctor';
      summary.attention_reason = 'At least one of your lab results is outside the range printed on the report.';
    }
    await db.from('ai_usage').insert({ kind: 'summary', units: 1 });
    return reply(200, { summary, model: ai.model });
  } catch (e) {
    const code = (e as Error)?.message ?? 'ai_failed';
    if (!MESSAGES[code]) console.error('health-explain failed', code.slice(0, 200));
    return reply(500, { error: code, message: MESSAGES[code] ?? MESSAGES.ai_failed });
  }
});
