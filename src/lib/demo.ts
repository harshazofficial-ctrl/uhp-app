// Web demo backend — used ONLY when EXPO_PUBLIC_DEMO=1 (the public website demo).
// It imitates the small part of the Supabase client the app uses, keeping
// everything in memory with made-up sample data. Nothing is sent anywhere,
// nothing is saved, and refreshing the page resets the demo.

type Row = Record<string, any>;
type Filter = (r: Row) => boolean;

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const now = new Date();

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
}
function iso(d: Date): string {
  return d.toISOString();
}
function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function daysAgo(n: number, hour = 9, minute = 0): Date {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const sampleImage =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100" viewBox="0 0 800 1100">
<rect width="800" height="1100" fill="#ffffff"/><rect width="800" height="120" fill="#0f766e"/>
<text x="40" y="75" font-family="Arial" font-size="36" fill="#ffffff" font-weight="bold">Sample Diagnostics Lab</text>
<text x="40" y="190" font-family="Arial" font-size="26" fill="#111">Patient: Demo User</text>
<text x="40" y="230" font-family="Arial" font-size="22" fill="#555">This is a sample report for the UHP demo.</text>
${['Haemoglobin 13.8 g/dL', 'Fasting glucose 104 mg/dL', 'HbA1c 5.9 %', 'Total cholesterol 192 mg/dL', 'Vitamin D 18 ng/mL']
  .map((t, i) => `<rect x="40" y="${300 + i * 90}" width="720" height="70" rx="10" fill="#f1f5f9"/><text x="70" y="${345 + i * 90}" font-family="Arial" font-size="26" fill="#111">${t}</text>`)
  .join('')}
<text x="40" y="1040" font-family="Arial" font-size="20" fill="#999">DEMO - not a real medical document</text></svg>`,
  );

// ---------- sample data ----------
function seed(): Record<string, Row[]> {
  const u = DEMO_USER_ID;
  const created = iso(daysAgo(40));
  const doc1 = uuid();
  const doc2 = uuid();
  const doc3 = uuid();
  const med1 = uuid();
  const med2 = uuid();
  const med3 = uuid();

  const measurements: Row[] = [];
  for (let i = 29; i >= 0; i--) {
    const add = (metric: string, value: number, unit: string, hour: number, value2: number | null = null, context: string | null = null) => {
      const d = daysAgo(i, hour, 15);
      measurements.push({
        id: uuid(), user_id: u, metric, value, value2, unit, context,
        measured_at: iso(d), local_date: localDate(d), note: null, source: 'manual', created_at: iso(d),
      });
    };
    const wave = Math.sin(i / 3);
    if (i % 2 === 0) add('weight', +(74.8 - (29 - i) * 0.06 + wave * 0.2).toFixed(1), 'kg', 7);
    add('blood_pressure', Math.round(126 + wave * 5 - (29 - i) * 0.15), 'mmHg', 8, Math.round(82 + wave * 3), null);
    add('heart_rate', Math.round(72 + wave * 4), 'bpm', 8);
    if (i % 3 === 0) add('glucose', Math.round(104 + wave * 9), 'mg/dL', 7, null, 'fasting');
    add('steps', Math.round(6500 + wave * 1800 + (29 - i) * 40), 'steps', 21);
    add('sleep', Math.round(410 + wave * 40), 'min', 6);
    if (i % 4 === 0) add('spo2', 98, '%', 9);
    if (i < 7) add('exercise', Math.round(30 + wave * 10), 'min', 18);
  }
  [8, 11, 13, 16].forEach((h) => {
    const d = new Date(now);
    d.setHours(h, 0, 0, 0);
    if (d <= now) measurements.push({ id: uuid(), user_id: u, metric: 'water', value: 500, value2: null, unit: 'ml', context: null, measured_at: iso(d), local_date: localDate(d), note: null, source: 'manual', created_at: iso(d) });
  });

  return {
    profiles: [{
      id: u, full_name: 'Demo User', date_of_birth: '1992-06-14', gender: 'prefer_not', blood_group: 'O+',
      height_cm: 172, weight_kg: 73, phone: '+91 90000 00000', emergency_contact_name: 'Family Contact',
      emergency_contact_phone: '+91 90000 00001', emergency_contact_relation: 'Sibling',
      emergency_notes: 'Sample emergency notes for the demo.', units: 'metric', language: 'en',
      created_at: created, updated_at: created,
    }],
    consents: ['terms_privacy', 'ai_processing', 'reminders'].map((t) => ({
      id: uuid(), user_id: u, consent_type: t, version: 'v1', granted: true, decided_at: created,
    })),
    medical_conditions: [
      { id: uuid(), user_id: u, kind: 'condition', name: 'Pre-diabetes', details: 'Diet and exercise plan', occurred_on: '2025-08-01', status: 'active', severity: 'mild', created_at: created, updated_at: created },
      { id: uuid(), user_id: u, kind: 'allergy', name: 'Penicillin', details: 'Skin rash', occurred_on: null, status: 'active', severity: 'moderate', created_at: created, updated_at: created },
      { id: uuid(), user_id: u, kind: 'family_history', name: 'Type 2 diabetes (father)', details: null, occurred_on: null, status: 'active', severity: null, created_at: created, updated_at: created },
    ],
    documents: [
      { id: doc1, user_id: u, category: 'lab_report', title: 'Annual blood test', doc_date: localDate(daysAgo(12)), provider_name: 'Sample Diagnostics Lab', doctor_name: 'Dr. A. Sample', department: 'Pathology', notes: null, storage_path: `${u}/${doc1}/report.svg`, mime_type: 'image/png', size_bytes: 182000, page_count: 1, status: 'ready', created_at: iso(daysAgo(12)), updated_at: iso(daysAgo(12)) },
      { id: doc2, user_id: u, category: 'prescription', title: 'Prescription — general check-up', doc_date: localDate(daysAgo(20)), provider_name: 'City Care Clinic', doctor_name: 'Dr. B. Example', department: 'General Medicine', notes: null, storage_path: `${u}/${doc2}/rx.svg`, mime_type: 'image/png', size_bytes: 96000, page_count: 1, status: 'ready', created_at: iso(daysAgo(20)), updated_at: iso(daysAgo(20)) },
      { id: doc3, user_id: u, category: 'lab_report', title: 'Thyroid profile', doc_date: localDate(daysAgo(95)), provider_name: 'Sample Diagnostics Lab', doctor_name: null, department: null, notes: null, storage_path: `${u}/${doc3}/thyroid.svg`, mime_type: 'image/png', size_bytes: 120000, page_count: 1, status: 'ready', created_at: iso(daysAgo(95)), updated_at: iso(daysAgo(95)) },
    ],
    ai_extractions: [],
    ai_usage: [],
    lab_explanations: [],
    prescription_items: [
      { id: uuid(), user_id: u, document_id: doc2, name: 'Vitamin D3', strength: '60,000 IU', dosage: '1 capsule', frequency: 'Once a week', duration: '8 weeks', instructions: 'After food', created_at: iso(daysAgo(20)) },
      { id: uuid(), user_id: u, document_id: doc2, name: 'Metformin', strength: '500 mg', dosage: '1 tablet', frequency: '1-0-1', duration: '3 months', instructions: 'After meals', created_at: iso(daysAgo(20)) },
    ],
    lab_results: [
      ['Haemoglobin', 13.8, 'g/dL', 13, 17, 'normal', 12], ['Fasting glucose', 104, 'mg/dL', 70, 100, 'high', 12],
      ['HbA1c', 5.9, '%', 4, 5.7, 'high', 12], ['Total cholesterol', 192, 'mg/dL', 0, 200, 'normal', 12],
      ['Vitamin D', 18, 'ng/mL', 30, 100, 'low', 12], ['TSH', 2.4, 'mIU/L', 0.4, 4.5, 'normal', 95],
      ['Fasting glucose', 112, 'mg/dL', 70, 100, 'high', 190], ['HbA1c', 6.1, '%', 4, 5.7, 'high', 190],
    ].map(([n, v, unit, lo, hi, flag, ago]) => ({
      id: uuid(), user_id: u, document_id: (ago as number) === 95 ? doc3 : doc1, test_name: n, value_text: String(v), value_num: v, unit,
      ref_text: `${lo}–${hi}`, ref_low: lo, ref_high: hi, flag, result_date: localDate(daysAgo(ago as number)), created_at: iso(daysAgo(ago as number)),
    })),
    medications: [
      { id: med1, user_id: u, name: 'Metformin', strength: '500 mg', form: 'tablet', dose: '1 tablet', instructions: 'After meals', as_needed: false, times: ['08:30', '20:30'], days: null, start_date: localDate(daysAgo(20)), end_date: null, reminders: true, status: 'active', source_item_id: null, document_id: doc2, created_at: iso(daysAgo(20)), updated_at: iso(daysAgo(20)) },
      { id: med2, user_id: u, name: 'Vitamin D3', strength: '60,000 IU', form: 'capsule', dose: '1 capsule', instructions: 'After food, Sundays', as_needed: false, times: ['09:00'], days: [0], start_date: localDate(daysAgo(20)), end_date: localDate(daysAgo(-36)), reminders: true, status: 'active', source_item_id: null, document_id: doc2, created_at: iso(daysAgo(20)), updated_at: iso(daysAgo(20)) },
      { id: med3, user_id: u, name: 'Paracetamol', strength: '650 mg', form: 'tablet', dose: '1 tablet', instructions: 'Only if fever or pain', as_needed: true, times: [], days: null, start_date: localDate(daysAgo(60)), end_date: null, reminders: false, status: 'active', source_item_id: null, document_id: null, created_at: iso(daysAgo(60)), updated_at: iso(daysAgo(60)) },
    ],
    dose_logs: (() => {
      const logs: Row[] = [];
      for (let i = 29; i >= 0; i--) {
        for (const t of ['08:30', '20:30']) {
          const [h, m] = t.split(':').map(Number);
          const when = daysAgo(i, h, m + 10);
          if (when > now) continue;
          const skipped = (i === 3 && t === '20:30') || (i === 11 && t === '08:30');
          logs.push({ id: uuid(), user_id: u, medication_id: med1, dose_date: localDate(when), dose_time: t, status: skipped ? 'skipped' : 'taken', logged_at: iso(when) });
        }
        const sunday = daysAgo(i, 9, 10);
        if (sunday.getDay() === 0 && i <= 20 && sunday <= now) {
          logs.push({ id: uuid(), user_id: u, medication_id: med2, dose_date: localDate(sunday), dose_time: '09:00', status: 'taken', logged_at: iso(sunday) });
        }
      }
      return logs;
    })(),
    measurements,
    timeline_events: [
      { id: uuid(), user_id: u, kind: 'test', title: 'Annual blood test', details: 'Glucose and HbA1c slightly high', provider: 'Sample Diagnostics Lab', occurred_on: localDate(daysAgo(12)), created_at: iso(daysAgo(12)) },
      { id: uuid(), user_id: u, kind: 'appointment', title: 'General check-up', details: 'Started Metformin and Vitamin D', provider: 'City Care Clinic', occurred_on: localDate(daysAgo(20)), created_at: iso(daysAgo(20)) },
      { id: uuid(), user_id: u, kind: 'vaccination', title: 'Flu vaccine', details: null, provider: 'City Care Clinic', occurred_on: localDate(daysAgo(70)), created_at: iso(daysAgo(70)) },
      { id: uuid(), user_id: u, kind: 'appointment', title: 'Follow-up visit', details: 'Review sugar levels', provider: 'City Care Clinic', occurred_on: localDate(daysAgo(-14)), created_at: iso(daysAgo(1)) },
    ],
  };
}

const db: Record<string, Row[]> = seed();
const table = (name: string): Row[] => (db[name] ??= []);

// ---------- query builder ----------
function cmp(a: any, b: any): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a < b ? -1 : a > b ? 1 : 0;
}

class Query implements PromiseLike<{ data: any; error: any }> {
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private lim: number | null = null;
  private from_: number | null = null;
  private to_: number | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private payload: any = null;
  private conflict: string[] = [];
  private returning = false;
  private join: string | null = null;

  constructor(private name: string) {}

  select(cols = '*') {
    if (this.op !== 'select') this.returning = true;
    if (cols.includes('documents(')) this.join = 'documents';
    return this;
  }
  insert(rows: any) { this.op = 'insert'; this.payload = rows; return this; }
  update(patch: any) { this.op = 'update'; this.payload = patch; return this; }
  upsert(rows: any, opts?: { onConflict?: string }) {
    this.op = 'upsert'; this.payload = rows;
    this.conflict = (opts?.onConflict ?? 'id').split(',').map((s) => s.trim());
    return this;
  }
  delete() { this.op = 'delete'; return this; }

  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this; }
  gt(c: string, v: any) { this.filters.push((r) => r[c] != null && r[c] > v); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] != null && r[c] >= v); return this; }
  lt(c: string, v: any) { this.filters.push((r) => r[c] != null && r[c] < v); return this; }
  lte(c: string, v: any) { this.filters.push((r) => r[c] != null && r[c] <= v); return this; }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  is(c: string, v: any) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, op: string, v: any) {
    if (op === 'is') this.filters.push((r) => (r[c] ?? null) !== v);
    else if (op === 'eq') this.filters.push((r) => r[c] !== v);
    return this;
  }
  ilike(c: string, pattern: string) {
    const re = new RegExp('^' + pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
    this.filters.push((r) => re.test(String(r[c] ?? '')));
    return this;
  }
  match(obj: Row) { Object.entries(obj).forEach(([k, v]) => this.eq(k, v)); return this; }
  or() { return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending ?? true }); return this; }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.from_ = a; this.to_ = b; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }

  private matches(r: Row) { return this.filters.every((f) => f(r)); }

  private run(): { data: any; error: any } {
    const rows = table(this.name);
    let out: Row[] = [];
    const stamp = iso(new Date());
    const fill = (r: Row): Row => ({
      id: uuid(),
      ...(this.name === 'profiles' ? {} : { user_id: DEMO_USER_ID }),
      created_at: stamp,
      ...(['profiles', 'medical_conditions', 'documents', 'medications'].includes(this.name) ? { updated_at: stamp } : {}),
      ...r,
    });

    if (this.op === 'insert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(fill);
      rows.push(...list);
      out = list;
    } else if (this.op === 'upsert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      out = list.map((p: Row) => {
        const full: Row = { user_id: DEMO_USER_ID, ...p };
        const hit = rows.find((r) => this.conflict.every((k) => r[k] === full[k]));
        if (hit) { Object.assign(hit, p, { updated_at: stamp }); return hit; }
        const n = fill(p); rows.push(n); return n;
      });
    } else if (this.op === 'update') {
      out = rows.filter((r) => this.matches(r));
      out.forEach((r) => Object.assign(r, this.payload, r.updated_at !== undefined ? { updated_at: stamp } : {}));
    } else if (this.op === 'delete') {
      out = rows.filter((r) => this.matches(r));
      db[this.name] = rows.filter((r) => !this.matches(r));
    } else {
      out = rows.filter((r) => this.matches(r));
    }

    if (this.op !== 'select' && !this.returning) return { data: null, error: null };

    out = out.map((r) => ({ ...r }));
    for (const o of [...this.orders].reverse()) out.sort((a, b) => cmp(a[o.col], b[o.col]) * (o.asc ? 1 : -1));
    if (this.from_ != null) out = out.slice(this.from_, (this.to_ ?? out.length) + 1);
    if (this.lim != null) out = out.slice(0, this.lim);
    if (this.join === 'documents') {
      out = out.map((r) => {
        const d = table('documents').find((x) => x.id === r.document_id);
        return { ...r, documents: d ? { title: d.title, doc_date: d.doc_date } : null };
      });
    }

    if (this.mode === 'single') {
      return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
    }
    if (this.mode === 'maybe') return { data: out[0] ?? null, error: null };
    return { data: out, error: null };
  }

  then<A = { data: any; error: any }, B = never>(
    ok?: ((v: { data: any; error: any }) => A | PromiseLike<A>) | null,
    fail?: ((e: any) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return new Promise<{ data: any; error: any }>((res) => setTimeout(() => res(this.run()), 60)).then(ok, fail);
  }
}

// ---------- auth ----------
const demoUser = {
  id: DEMO_USER_ID,
  email: 'demo@uhp.app',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: { full_name: 'Demo User' },
  created_at: iso(daysAgo(40)),
};
let session: any = { access_token: 'demo', token_type: 'bearer', expires_in: 3600, refresh_token: 'demo', user: demoUser };
const listeners = new Set<(event: string, s: any) => void>();
const emit = (event: string) => listeners.forEach((l) => l(event, session));
const ok = <T,>(data: T) => Promise.resolve({ data, error: null });
const off = () => Promise.resolve({ data: null, error: { message: 'This feature is switched off in the web demo.' } });

export const demoSupabase: any = {
  from: (name: string) => new Query(name),
  rpc: () => ok(null),
  auth: {
    getSession: () => ok({ session }),
    getUser: () => ok({ user: session?.user ?? null }),
    onAuthStateChange: (cb: (event: string, s: any) => void) => {
      listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
    },
    signInWithPassword: () => { session = { ...session, user: demoUser }; emit('SIGNED_IN'); return ok({ session, user: demoUser }); },
    signUp: () => { session = { ...session, user: demoUser }; emit('SIGNED_IN'); return ok({ session, user: demoUser }); },
    signOut: () => { session = null; emit('SIGNED_OUT'); return ok(null); },
    resetPasswordForEmail: () => ok({}),
    updateUser: () => ok({ user: demoUser }),
    startAutoRefresh: () => {},
    stopAutoRefresh: () => {},
  },
  storage: {
    from: () => ({
      upload: (path: string) => ok({ path }),
      remove: () => ok([]),
      createSignedUrl: () => ok({ signedUrl: sampleImage }),
      download: () => off(),
    }),
  },
  functions: {
    invoke: (name: string) => {
      if (name === 'places-search') return ok({ places: [], results: [] });
      return off();
    },
  },
};
