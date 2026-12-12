// Export my data — two formats, built on this phone and handed to the iPhone
// share sheet (save to Files, AirDrop, email…). Nothing is uploaded anywhere.
//  * Complete data (JSON): every row UHP holds about you, machine-readable.
//  * Health summary (PDF): a readable summary to keep or show a doctor.
// Document files themselves (photos / PDFs) are not copied into these files;
// each can be opened and shared from its record.

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { supabase } from '../../lib/supabase';
import { localISO } from '../meds/schedule';
import { formatValue, Measurement, METRIC_ORDER, METRICS } from '../track/metrics';

const TABLES = [
  'profiles',
  'consents',
  'medical_conditions',
  'documents',
  'prescription_items',
  'lab_results',
  'medications',
  'dose_logs',
  'measurements',
  'timeline_events',
] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, unknown>;

async function fetchAll(table: Table): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + 999);
    if (error) throw new Error(`Could not read your ${table.replace('_', ' ')}.`);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export async function collectAll(): Promise<Record<Table, Row[]>> {
  const result = {} as Record<Table, Row[]>;
  for (const t of TABLES) result[t] = await fetchAll(t);
  return result;
}

async function share(uri: string, mimeType: string, uti: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType, UTI: uti, dialogTitle: title });
}

export async function exportJson(email: string | null | undefined): Promise<void> {
  const data = await collectAll();
  const payload = {
    app: 'UHP – Universal Health Partner',
    format_version: 1,
    exported_at: new Date().toISOString(),
    account_email: email ?? null,
    note: 'All information UHP stores for this account. Document files (photos/PDFs) are not included; open each record in UHP to download it.',
    ...data,
  };
  const file = new File(Paths.cache, `UHP-data-${localISO()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(payload, null, 2));
  await share(file.uri, 'application/json', 'public.json', 'Your UHP data');
}

// ---------------------------------------------------------------------
// Readable PDF summary
// ---------------------------------------------------------------------
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fmtDate = (iso: unknown) => {
  if (!iso || typeof iso !== 'string') return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const table = (headers: string[], rows: string[][]) =>
  rows.length
    ? `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`
    : '<p class="muted">None recorded.</p>';

export async function exportPdf(email: string | null | undefined): Promise<void> {
  const d = await collectAll();
  const p = (d.profiles[0] ?? {}) as Row;

  const conditions = d.medical_conditions.map((c) => [
    String(c.kind ?? '').replace('_', ' '),
    String(c.name ?? ''),
    fmtDate(c.occurred_on),
    String(c.status ?? ''),
    String(c.details ?? ''),
  ]);

  const meds = d.medications
    .filter((m) => m.status === 'active')
    .map((m) => [
      [m.name, m.strength].filter(Boolean).join(' '),
      String(m.dose ?? ''),
      m.as_needed ? 'Only when needed' : ((m.times as string[]) ?? []).join(', '),
      `${fmtDate(m.start_date)}${m.end_date ? ` – ${fmtDate(m.end_date)}` : ' – ongoing'}`,
      String(m.instructions ?? ''),
    ]);

  const ms = d.measurements
    .map((r) => ({ ...(r as unknown as Measurement), value: Number(r.value), value2: r.value2 == null ? null : Number(r.value2) }))
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at));
  const latest = METRIC_ORDER.filter((k) => METRICS[k].kind === 'reading')
    .map((k) => ms.find((m) => m.metric === k))
    .filter((m): m is Measurement => !!m)
    .map((m) => [METRICS[m.metric].label, formatValue(m), fmtDate(m.local_date)]);
  const recentReadings = ms
    .filter((m) => METRICS[m.metric].kind === 'reading')
    .slice(0, 40)
    .map((m) => [fmtDate(m.local_date), METRICS[m.metric].label, formatValue(m), String(m.context ?? ''), String(m.note ?? '')]);

  const labs = [...d.lab_results]
    .sort((a, b) => String(b.result_date ?? '').localeCompare(String(a.result_date ?? '')))
    .slice(0, 80)
    .map((l) => [
      fmtDate(l.result_date),
      String(l.test_name ?? ''),
      [l.value_text, l.unit].filter((x) => x !== null && x !== undefined && x !== '').join(' '),
      String(l.ref_text ?? ''),
      l.flag && l.flag !== 'unknown' ? String(l.flag) : '',
    ]);

  const docs = [...d.documents]
    .sort((a, b) => String(b.doc_date ?? b.created_at).localeCompare(String(a.doc_date ?? a.created_at)))
    .map((x) => [fmtDate(x.doc_date ?? x.created_at), String(x.title ?? ''), String(x.category ?? '').replace('_', ' '), String(x.provider_name ?? '')]);

  const events = [...d.timeline_events]
    .sort((a, b) => String(b.occurred_on).localeCompare(String(a.occurred_on)))
    .map((e) => [fmtDate(e.occurred_on), String(e.kind ?? '').replace('_', ' '), String(e.title ?? ''), String(e.provider ?? '')]);

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #13294B; font-size: 11px; margin: 28px; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 22px 0 6px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #eee; vertical-align: top; }
  th { background: #F3F0EB; font-weight: 600; } .muted { color: #6B7280; } .box { background: #F3F0EB; padding: 8px 10px; border-radius: 6px; }
</style></head><body>
<h1>Health summary</h1>
<p class="muted">Prepared with UHP – Universal Health Partner on ${esc(fmtDate(localISO()))}${email ? ` for ${esc(email)}` : ''}.</p>
<p class="box">This summary contains information entered by the account holder, or read from their documents by AI and then checked by them.
It is not a clinical record and has not been verified by a healthcare professional.</p>

<h2>Personal details</h2>
${table(['Name', 'Date of birth', 'Blood group', 'Height', 'Weight'], [[
    String(p.full_name ?? ''),
    fmtDate(p.date_of_birth),
    String(p.blood_group ?? ''),
    p.height_cm ? `${p.height_cm} cm` : '',
    p.weight_kg ? `${p.weight_kg} kg` : '',
  ]])}
${p.emergency_contact_name ? `<p><b>Emergency contact:</b> ${esc(p.emergency_contact_name)} ${p.emergency_contact_relation ? `(${esc(p.emergency_contact_relation)})` : ''} ${esc(p.emergency_contact_phone ?? '')}</p>` : ''}
${p.emergency_notes ? `<p><b>Emergency notes:</b> ${esc(p.emergency_notes)}</p>` : ''}

<h2>Medical history, allergies and surgeries</h2>
${table(['Type', 'Name', 'Date', 'Status', 'Details'], conditions)}

<h2>Current medicines</h2>
${table(['Medicine', 'Dose', 'Times', 'Dates', 'Instructions'], meds)}

<h2>Latest readings</h2>
${table(['Measurement', 'Value', 'Date'], latest)}

<h2>Recent readings (up to 40)</h2>
${table(['Date', 'Measurement', 'Value', 'When', 'Note'], recentReadings)}

<h2>Laboratory results (checked by the user)</h2>
${table(['Date', 'Test', 'Result', 'Reference range', 'Flag on report'], labs)}

<h2>Health events</h2>
${table(['Date', 'Type', 'Event', 'Provider'], events)}

<h2>Documents stored in UHP</h2>
${table(['Date', 'Title', 'Type', 'Provider'], docs)}
</body></html>`;

  const { uri } = await Print.printToFileAsync({ html });
  // Give the file a clear name before sharing.
  const src = new File(uri);
  const named = new File(Paths.cache, `UHP-health-summary-${localISO()}.pdf`);
  if (named.exists) named.delete();
  src.copy(named);
  await share(named.uri, 'application/pdf', 'com.adobe.pdf', 'Your UHP health summary');
}
