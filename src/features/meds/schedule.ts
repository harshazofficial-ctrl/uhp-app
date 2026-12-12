// Schedule helpers — work out which doses are due on a given day, and turn
// prescription wording ("1-0-1", "BD", "5 days") into SUGGESTED times.
// Suggestions are only a starting point: the user always checks them.

import { DAY_LABELS, DoseLog, Medication } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

// Local date as YYYY-MM-DD (not UTC — the user's own calendar day).
export function localISO(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return localISO(new Date(y, m - 1, d + days));
}

export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() + 1; // 1 = Sunday
}

export function isValidTime(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

export function formatTime(t: string): string {
  if (!isValidTime(t)) return t;
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function sortTimes(times: string[]): string[] {
  return [...new Set(times)].sort();
}

// Is this medicine scheduled (not "as needed") on the given day?
export function isScheduledOn(med: Medication, iso: string): boolean {
  if (med.status !== 'active' || med.as_needed) return false;
  if (iso < med.start_date) return false;
  if (med.end_date && iso > med.end_date) return false;
  if (med.days && !med.days.includes(dayNumber(iso))) return false;
  return med.times.length > 0;
}

export type DueDose = { med: Medication; time: string; log: DoseLog | null };

export function dosesForDate(meds: Medication[], logs: DoseLog[], iso: string): DueDose[] {
  const out: DueDose[] = [];
  for (const med of meds) {
    if (!isScheduledOn(med, iso)) continue;
    for (const time of med.times) {
      const log = logs.find((l) => l.medication_id === med.id && l.dose_date === iso && l.dose_time === time) ?? null;
      out.push({ med, time, log });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

// A dose counts as "late" one hour after its time, if not marked.
export function isLate(dose: DueDose, iso: string, now = new Date()): boolean {
  if (dose.log) return false;
  const today = localISO(now);
  if (iso < today) return true;
  if (iso > today) return false;
  const [h, m] = dose.time.split(':').map(Number);
  return now.getHours() * 60 + now.getMinutes() > h * 60 + m + 60;
}

export function medTitle(med: Pick<Medication, 'name' | 'strength'>): string {
  return med.strength ? `${med.name} ${med.strength}` : med.name;
}

export function scheduleSummary(med: Medication): string {
  if (med.as_needed) return 'Only when needed';
  const times = med.times.map(formatTime).join(', ');
  const days =
    !med.days || med.days.length === 7 ? 'Every day' : med.days.map((d) => DAY_LABELS[d - 1]).join(', ');
  return `${days} · ${times}`;
}

export function dateRangeSummary(med: Medication): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  if (med.end_date) return `${fmt(med.start_date)} – ${fmt(med.end_date)}`;
  return `From ${fmt(med.start_date)} · ongoing`;
}

// ---------------------------------------------------------------------
// Suggestions from prescription text
// ---------------------------------------------------------------------
export const PRESET_TIMES = [
  { label: 'Morning', time: '08:00' },
  { label: 'Afternoon', time: '14:00' },
  { label: 'Evening', time: '18:00' },
  { label: 'Night', time: '21:00' },
];

export type FrequencySuggestion = { times: string[]; asNeeded: boolean } | null;

export function suggestFromFrequency(text: string | null | undefined): FrequencySuggestion {
  if (!text) return null;
  const t = text.toLowerCase();

  if (/\b(sos|prn|as needed|when needed|if needed|as required)\b/.test(t)) return { times: [], asNeeded: true };

  // Indian notation: 1-0-1, 1-1-1, 0-0-1, ½-0-½ (morning-afternoon-night)
  const dash = t.match(/([0-9½.]+)\s*-\s*([0-9½.]+)\s*-\s*([0-9½.]+)/);
  if (dash) {
    const slots = ['08:00', '14:00', '21:00'];
    const times = [dash[1], dash[2], dash[3]]
      .map((v, i) => (v !== '0' ? slots[i] : null))
      .filter((v): v is string => !!v);
    if (times.length) return { times, asNeeded: false };
  }

  if (/\b(qid|qds|four times)\b/.test(t)) return { times: ['08:00', '12:00', '16:00', '20:00'], asNeeded: false };
  if (/\b(tds|tid|thrice|three times|3 times)\b/.test(t)) return { times: ['08:00', '14:00', '20:00'], asNeeded: false };
  if (/\b(bd|bid|twice|two times|2 times|12 hourly|every 12 hours)\b/.test(t)) return { times: ['08:00', '20:00'], asNeeded: false };
  if (/\b(hs|bedtime|at night|night)\b/.test(t)) return { times: ['21:00'], asNeeded: false };
  if (/\b(od|once|daily|morning|1 time|every day)\b/.test(t)) return { times: ['08:00'], asNeeded: false };
  return null;
}

// "5 days", "1 week", "2 weeks", "1 month" → number of days (or null)
export function suggestDurationDays(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = text.toLowerCase().match(/(\d+)\s*(day|days|d|week|weeks|wk|wks|month|months)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!n || n > 365) return null;
  if (m[2].startsWith('w')) return n * 7;
  if (m[2].startsWith('m')) return n * 30;
  return n;
}
