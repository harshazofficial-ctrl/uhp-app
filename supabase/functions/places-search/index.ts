// =====================================================================
// UHP — places-search (Supabase Edge Function)
//
// Finds nearby hospitals, specialist doctors, pharmacies and labs with
// Google Places API (New) Text Search, and returns a Google Static Map
// image with numbered pins that match the list (Google's rules require
// Places results shown on a map to be on a Google map).
//
// * The Google key stays here on the server (secret GOOGLE_MAPS_API_KEY).
// * Signed-in users only; 60 searches per user per day.
// * The location is rounded to about 100 m and is never stored or logged.
// * Results are not stored (Google's terms do not allow caching them).
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const DAILY_LIMIT = 60;
const RADIUS_M = 10_000;
const PIN_LABELS = '123456789ABCDEFGHIJK';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.primaryTypeDisplayName',
  'places.businessStatus',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.currentOpeningHours.openNow',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
].join(',');

// What each category searches for.
function queryFor(category: string, specialty: string, text: string): { textQuery: string; includedType?: string } | null {
  const clean = (s: string) => s.replace(/[^\p{L}\p{N} &'\-.,]/gu, '').trim().slice(0, 80);
  const free = clean(text);
  switch (category) {
    case 'hospital':
      return { textQuery: free ? `${free} hospital` : 'hospital', includedType: 'hospital' };
    case 'pharmacy':
      return { textQuery: free ? `${free} pharmacy` : 'pharmacy', includedType: 'pharmacy' };
    case 'lab':
      return { textQuery: free ? `${free} diagnostic lab` : 'diagnostic laboratory blood test centre' };
    case 'specialist': {
      const sp = clean(specialty);
      if (!sp && !free) return null;
      return { textQuery: [free, sp || 'doctor'].filter(Boolean).join(' '), includedType: 'doctor' };
    }
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? req.headers.get('apikey');
  const googleKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
  if (!supabaseUrl || !anonKey) return reply(500, { error: 'server_misconfigured', message: 'UHP is not set up correctly yet.' });
  if (!googleKey) return reply(503, { error: 'not_configured', message: 'Nearby search is not set up yet. Please let the app admin know.' });

  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await db.auth.getUser(authHeader.slice('Bearer '.length));
  if (userError || !userData?.user) return reply(401, { error: 'not_signed_in', message: 'Please sign in again.' });

  let body: { category?: string; specialty?: string; text?: string; lat?: number; lng?: number; open_now?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    // handled below
  }
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return reply(400, { error: 'bad_request', message: 'Your location could not be read.' });
  }
  // Round to ~100 m: precise enough to find nearby places, less revealing.
  const rLat = Math.round(lat * 1000) / 1000;
  const rLng = Math.round(lng * 1000) / 1000;

  const q = queryFor(String(body.category ?? ''), String(body.specialty ?? ''), String(body.text ?? ''));
  if (!q) return reply(400, { error: 'bad_request', message: 'Choose what to search for.' });

  // Daily limit (reuses the usage counter; nothing about the search is stored)
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'places_search')
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return reply(429, { error: 'limit', message: "You've reached today's limit for nearby searches. Please try again tomorrow." });
  }

  // 1. Places search
  const searchBody: Record<string, unknown> = {
    textQuery: q.textQuery,
    languageCode: 'en',
    pageSize: 20,
    rankPreference: 'DISTANCE',
    locationBias: { circle: { center: { latitude: rLat, longitude: rLng }, radius: RADIUS_M } },
  };
  if (q.includedType) searchBody.includedType = q.includedType;
  if (body.open_now) searchBody.openNow = true;

  let places: Record<string, unknown>[] = [];
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': googleKey, 'X-Goog-FieldMask': FIELD_MASK },
      body: JSON.stringify(searchBody),
    });
    if (!res.ok) {
      let msg = '';
      try {
        const b = await res.json();
        msg = String(b?.error?.status ?? '') + ' ' + String(b?.error?.message ?? '').slice(0, 200);
      } catch {
        // ignore
      }
      console.error('places_error', res.status, msg);
      if (res.status === 403 || res.status === 401) {
        return reply(503, { error: 'not_configured', message: 'Nearby search is not set up correctly. Please let the app admin know.' });
      }
      if (res.status === 429) return reply(503, { error: 'busy', message: 'The map service is busy. Please try again in a minute.' });
      return reply(502, { error: 'search_failed', message: 'The search did not work. Please try again.' });
    }
    const data = await res.json();
    places = Array.isArray(data?.places) ? data.places : [];
  } catch (e) {
    console.error('places_fetch_failed', (e as Error)?.message ?? '');
    return reply(502, { error: 'search_failed', message: 'The search did not work. Please check your internet and try again.' });
  }

  await db.from('ai_usage').insert({ kind: 'places_search', units: 1 });

  const results = places
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY')
    .map((p) => {
      const loc = (p.location ?? {}) as { latitude?: number; longitude?: number };
      return {
        id: String(p.id ?? ''),
        name: String((p.displayName as { text?: string } | undefined)?.text ?? 'Unnamed place'),
        address: String(p.formattedAddress ?? ''),
        lat: Number(loc.latitude),
        lng: Number(loc.longitude),
        type: (p.primaryTypeDisplayName as { text?: string } | undefined)?.text ?? null,
        phone: (p.nationalPhoneNumber as string | undefined) ?? null,
        phone_intl: (p.internationalPhoneNumber as string | undefined) ?? null,
        open_now: (p.currentOpeningHours as { openNow?: boolean } | undefined)?.openNow ?? null,
        temporarily_closed: p.businessStatus === 'CLOSED_TEMPORARILY',
        rating: typeof p.rating === 'number' ? p.rating : null,
        rating_count: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
        maps_url: (p.googleMapsUri as string | undefined) ?? null,
      };
    })
    .filter((r) => r.id && isFinite(r.lat) && isFinite(r.lng));

  // 2. Google Static Map with numbered pins (first 20 results) and "you are here"
  let map: string | null = null;
  try {
    const params = new URLSearchParams({ size: '640x360', scale: '2', maptype: 'roadmap', key: googleKey });
    const markers: string[] = [`color:0x13294B|size:mid|${rLat},${rLng}`];
    results.slice(0, PIN_LABELS.length).forEach((r, i) => {
      markers.push(`color:0x2F8F83|label:${PIN_LABELS[i]}|${r.lat.toFixed(5)},${r.lng.toFixed(5)}`);
    });
    const url =
      'https://maps.googleapis.com/maps/api/staticmap?' +
      params.toString() +
      markers.map((m) => '&markers=' + encodeURIComponent(m)).join('');
    const res = await fetch(results.length ? url : url + `&center=${rLat},${rLng}&zoom=13`);
    if (res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      map = `data:${res.headers.get('content-type')};base64,${btoa(bin)}`;
    } else {
      console.error('static_map_failed', res.status);
    }
  } catch (e) {
    console.error('static_map_error', (e as Error)?.message ?? '');
  }

  return reply(200, { results, map, labels: PIN_LABELS.slice(0, Math.min(results.length, PIN_LABELS.length)), center: { lat: rLat, lng: rLng } });
});
