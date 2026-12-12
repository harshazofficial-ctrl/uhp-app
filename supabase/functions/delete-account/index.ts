// =====================================================================
// UHP — delete-account (Supabase Edge Function)
//
// Permanently deletes the CALLER's own account:
//   1. checks who is calling from their own sign-in token (never trusts
//      an id sent in the request body),
//   2. requires the confirmation word "DELETE" in the request,
//   3. deletes every file in the caller's private storage folder,
//   4. deletes the sign-in account. All database rows (profile, records,
//      medicines, readings, timeline…) are removed automatically because
//      each table references the account with ON DELETE CASCADE.
//
// Uses the service-role key only inside this function, and only for the
// caller's own data. Nothing about the user's content is logged.
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'documents';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    // handled below
  }
  if (body.confirm !== 'DELETE') return reply(400, { error: 'not_confirmed', message: 'Please confirm by typing DELETE.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    console.error('delete-account: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return reply(500, { error: 'server_misconfigured', message: 'Account deletion is not set up yet. Please try later.' });
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Who is calling? (verified by Supabase from the token itself)
  const token = authHeader.slice('Bearer '.length);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });
  const uid = userData.user.id;

  // 2. Delete all of the caller's files: <uid>/<docId>/<file>
  try {
    const folders = await listAll(admin, uid);
    const paths: string[] = [];
    for (const folder of folders) {
      const files = await listAll(admin, `${uid}/${folder}`);
      for (const f of files) paths.push(`${uid}/${folder}/${f}`);
    }
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage.from(BUCKET).remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
  } catch (e) {
    console.error('delete-account: storage cleanup failed', (e as Error)?.message ?? 'unknown');
    return reply(500, { error: 'storage_failed', message: 'Your account was not deleted because some files could not be removed. Please try again.' });
  }

  // 3. Delete the account (database rows follow via ON DELETE CASCADE)
  const { error: delError } = await admin.auth.admin.deleteUser(uid);
  if (delError) {
    console.error('delete-account: deleteUser failed', delError.message);
    return reply(500, {
      error: 'delete_failed',
      message: 'Your files were removed but the account could not be deleted. Please try again.',
    });
  }

  return reply(200, { ok: true });
});

// List every entry name in a storage folder (handles paging).
async function listAll(admin: ReturnType<typeof createClient>, prefix: string): Promise<string[]> {
  const names: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    if (!data?.length) break;
    names.push(...data.map((d) => d.name).filter((n) => n && n !== '.emptyFolderPlaceholder'));
    if (data.length < 1000) break;
  }
  return names;
}
