// Insights worked out on the phone from the user's own entries — plain
// arithmetic, no AI. Every insight says how many entries it is based on,
// and nothing is shown unless there is enough data to be meaningful.
// Wording is neutral ("higher", "lower") — never "better", "worse" or a
// judgement about health.

import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays, isScheduledOn, localISO } from '../meds/schedule';
import { DoseLog, Medication } from '../meds/types';
import { formatMinutes, fromBaseUnit, Measurement, MetricKey, toBaseUnit, Unit } from '../track/metrics';
import { LabResultRow } from '../scanner/types';

export type Insight = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  headline: string; // the main number
  detail: string; // one or two short sentences
  basis: string; // "Based on 6 readings in the last 14 days"
  route?: string;
  fact: string; // one line for the AI summary
};

export type LabTrend = {
  key: string; // lower-case test name
  name: string;
  latest: LabResultRow;
  previous: LabResultRow | null;
  count: number;
  change: string | null; // "up 0.4 mg/dL since 3 Mar 2026"
  outOfRange: boolean;
};

const fmtNum = (v: number, d = 0) => v.toLocaleString(undefined, { maximumFractionDigits: d });
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

function within(ms: Measurement[], metric: MetricKey, from: string, to: string) {
  return ms.filter((m) => m.metric === metric && m.local_date >= from && m.local_date <= to);
}

function direction(now: number, before: number, unitLabel: string, decimals = 0): string {
  const diff = now - before;
  const threshold = decimals ? 0.05 : 0.5;
  if (Math.abs(diff) < threshold) return 'about the same as the 2 weeks before';
  return `${diff > 0 ? 'higher' : 'lower'} than the 2 weeks before (${fmtNum(before, decimals)}${unitLabel})`;
}

// ---------------------------------------------------------------------
// Medicines
// ---------------------------------------------------------------------
export function adherence(meds: Medication[], logs: DoseLog[], days: number, now = new Date()) {
  const today = localISO(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let scheduled = 0;
  let taken = 0;
  let skipped = 0;
  const perMed = new Map<string, { name: string; scheduled: number; taken: number }>();

  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    for (const med of meds) {
      if (!isScheduledOn(med, day)) continue;
      // Only count days since the medicine was added to UHP.
      if (day < med.created_at.slice(0, 10)) continue;
      for (const t of med.times) {
        if (day === today) {
          const [h, m] = t.split(':').map(Number);
          if (h * 60 + m > nowMin) continue; // not due yet
        }
        scheduled += 1;
        const log = logs.find((l) => l.medication_id === med.id && l.dose_date === day && l.dose_time === t);
        if (log?.status === 'taken') taken += 1;
        if (log?.status === 'skipped') skipped += 1;
        const pm = perMed.get(med.id) ?? { name: med.strength ? `${med.name} ${med.strength}` : med.name, scheduled: 0, taken: 0 };
        pm.scheduled += 1;
        if (log?.status === 'taken') pm.taken += 1;
        perMed.set(med.id, pm);
      }
    }
  }
  return { scheduled, taken, skipped, notMarked: scheduled - taken - skipped, perMed: [...perMed.values()] };
}

// ---------------------------------------------------------------------
// Readings and habits
// ---------------------------------------------------------------------
export function computeInsights(input: {
  meds: Medication[];
  logs: DoseLog[];
  measurements: Measurement[];
  waterGoal: number;
  glucoseUnit: Unit;
  now?: Date;
}): Insight[] {
  const { meds, logs, measurements: ms, waterGoal, glucoseUnit } = input;
  const now = input.now ?? new Date();
  const today = localISO(now);
  const recentFrom = addDays(today, -13);
  const prevFrom = addDays(today, -27);
  const prevTo = addDays(today, -14);
  const out: Insight[] = [];

  // Medicines (last 7 days)
  const active = meds.filter((m) => m.status === 'active' && !m.as_needed);
  const a7 = adherence(active, logs, 7, now);
  if (a7.scheduled > 0) {
    const pct = Math.round((a7.taken / a7.scheduled) * 100);
    const a30 = adherence(active, logs, 30, now);
    const pct30 = a30.scheduled ? Math.round((a30.taken / a30.scheduled) * 100) : null;
    out.push({
      key: 'adherence',
      icon: 'medkit-outline',
      title: 'Medicines taken',
      headline: `${pct}% this week`,
      detail:
        `${a7.taken} of ${a7.scheduled} doses marked as taken` +
        (a7.skipped ? `, ${a7.skipped} skipped` : '') +
        (a7.notMarked ? `, ${a7.notMarked} not marked` : '') +
        '.' +
        (pct30 !== null && a30.scheduled > a7.scheduled ? ` Last 30 days: ${pct30}%.` : ''),
      basis: 'Doses due in the last 7 days, from your medicine list',
      route: '/meds',
      fact: `Medicines: ${a7.taken} of ${a7.scheduled} scheduled doses marked taken in the last 7 days (${pct}%), ${a7.skipped} skipped, ${a7.notMarked} not marked.`,
    });
  }

  // Blood pressure
  const bpNow = within(ms, 'blood_pressure', recentFrom, today);
  const bpPrev = within(ms, 'blood_pressure', prevFrom, prevTo);
  if (bpNow.length >= 2) {
    const s = avg(bpNow.map((m) => m.value));
    const d = avg(bpNow.map((m) => m.value2 ?? 0));
    const detail =
      bpPrev.length >= 2
        ? `Top number ${direction(s, avg(bpPrev.map((m) => m.value)), '', 0)}.`
        : 'Keep logging to see how this changes over time.';
    out.push({
      key: 'bp',
      icon: 'speedometer-outline',
      title: 'Blood pressure',
      headline: `${fmtNum(s)}/${fmtNum(d)} mmHg average`,
      detail,
      basis: `Based on ${bpNow.length} readings in the last 14 days`,
      route: '/track/blood_pressure',
      fact:
        `Blood pressure: average ${fmtNum(s)}/${fmtNum(d)} mmHg from ${bpNow.length} readings in the last 14 days` +
        (bpPrev.length >= 2
          ? `; previous 14 days ${fmtNum(avg(bpPrev.map((m) => m.value)))}/${fmtNum(avg(bpPrev.map((m) => m.value2 ?? 0)))} mmHg from ${bpPrev.length} readings.`
          : '.'),
    });
  }

  // Glucose (fasting if there are enough fasting readings)
  const gAll = within(ms, 'glucose', recentFrom, today);
  const gFast = gAll.filter((m) => m.context === 'fasting');
  const gUse = gFast.length >= 2 ? gFast : gAll;
  if (gUse.length >= 2) {
    const conv = (m: Measurement) => fromBaseUnit('glucose', toBaseUnit('glucose', m.value, m.unit), glucoseUnit);
    const dec = glucoseUnit === 'mmol/L' ? 1 : 0;
    const v = avg(gUse.map(conv));
    const prev = within(ms, 'glucose', prevFrom, prevTo).filter((m) => (gUse === gFast ? m.context === 'fasting' : true));
    const label = gUse === gFast ? 'Fasting glucose' : 'Blood glucose';
    out.push({
      key: 'glucose',
      icon: 'eyedrop-outline',
      title: label,
      headline: `${fmtNum(v, dec)} ${glucoseUnit} average`,
      detail: prev.length >= 2 ? `${direction(v, avg(prev.map(conv)), ` ${glucoseUnit}`, dec).replace(/^./, (c) => c.toUpperCase())}.` : 'Keep logging to see how this changes over time.',
      basis: `Based on ${gUse.length} readings in the last 14 days`,
      route: '/track/glucose',
      fact: `${label}: average ${fmtNum(v, dec)} ${glucoseUnit} from ${gUse.length} readings in the last 14 days${prev.length >= 2 ? `; previous 14 days ${fmtNum(avg(prev.map(conv)), dec)} ${glucoseUnit}` : ''}.`,
    });
  }

  // Weight (change over 30 days)
  const w = within(ms, 'weight', addDays(today, -29), today).sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  if (w.length >= 2) {
    const first = w[0];
    const last = w[w.length - 1];
    const diff = last.value - first.value;
    out.push({
      key: 'weight',
      icon: 'barbell-outline',
      title: 'Weight',
      headline: `${fmtNum(last.value, 1)} kg`,
      detail:
        Math.abs(diff) < 0.1
          ? `About the same as on ${shortDate(first.local_date)}.`
          : `${diff > 0 ? 'Up' : 'Down'} ${fmtNum(Math.abs(diff), 1)} kg since ${shortDate(first.local_date)}.`,
      basis: `Based on ${w.length} entries in the last 30 days`,
      route: '/track/weight',
      fact: `Weight: ${fmtNum(last.value, 1)} kg latest; ${fmtNum(first.value, 1)} kg on ${first.local_date} (${w.length} entries in 30 days).`,
    });
  }

  // Resting heart rate / oxygen (simple averages)
  for (const [metric, title, icon, unit] of [
    ['heart_rate', 'Heart rate', 'heart-outline', 'bpm'],
    ['spo2', 'Oxygen saturation', 'fitness-outline', '%'],
  ] as const) {
    const rows = within(ms, metric, recentFrom, today);
    if (rows.length >= 2) {
      const v = avg(rows.map((m) => m.value));
      out.push({
        key: metric,
        icon,
        title,
        headline: `${fmtNum(v)} ${unit} average`,
        detail: `Lowest ${fmtNum(Math.min(...rows.map((m) => m.value)))}, highest ${fmtNum(Math.max(...rows.map((m) => m.value)))} ${unit}.`,
        basis: `Based on ${rows.length} readings in the last 14 days`,
        route: `/track/${metric}`,
        fact: `${title}: average ${fmtNum(v)} ${unit} from ${rows.length} readings in the last 14 days.`,
      });
    }
  }

  // Daily totals helper (last 7 days)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const prevWeek = Array.from({ length: 7 }, (_, i) => addDays(today, i - 13));
  const totals = (metric: MetricKey, days: string[]) =>
    days
      .map((d) => ms.filter((m) => m.metric === metric && m.local_date === d).reduce((a, m) => a + m.value, 0))
      .filter((v) => v > 0);

  // Sleep
  const sleep = totals('sleep', week);
  if (sleep.length >= 3) {
    const mean = avg(sleep);
    const spread = Math.max(...sleep) - Math.min(...sleep);
    out.push({
      key: 'sleep',
      icon: 'moon-outline',
      title: 'Sleep',
      headline: `${formatMinutes(mean)} a night`,
      detail:
        spread <= 60
          ? 'Your sleep length was fairly regular this week.'
          : `Your sleep length varied by up to ${formatMinutes(spread)} between nights.`,
      basis: `Based on ${sleep.length} nights logged in the last 7 days`,
      route: '/track/sleep',
      fact: `Sleep: average ${formatMinutes(mean)} on ${sleep.length} logged nights in the last 7 days; shortest ${formatMinutes(Math.min(...sleep))}, longest ${formatMinutes(Math.max(...sleep))}.`,
    });
  }

  // Steps
  const steps = totals('steps', week);
  if (steps.length >= 2) {
    const mean = avg(steps);
    const prev = totals('steps', prevWeek);
    out.push({
      key: 'steps',
      icon: 'footsteps-outline',
      title: 'Steps',
      headline: `${fmtNum(mean)} a day`,
      detail:
        prev.length >= 2
          ? `${avg(steps) >= avg(prev) ? 'More' : 'Fewer'} than the week before (${fmtNum(avg(prev))} a day).`
          : 'Average of the days you logged.',
      basis: `Based on ${steps.length} days logged in the last 7 days`,
      route: '/track/steps',
      fact: `Steps: average ${fmtNum(mean)} per logged day (${steps.length} days) in the last 7 days${prev.length >= 2 ? `; previous week ${fmtNum(avg(prev))}` : ''}.`,
    });
  }

  // Exercise
  const ex = totals('exercise', week);
  if (ex.length >= 1) {
    const total = ex.reduce((a, b) => a + b, 0);
    out.push({
      key: 'exercise',
      icon: 'bicycle-outline',
      title: 'Exercise',
      headline: `${formatMinutes(total)} this week`,
      detail: `On ${ex.length} day${ex.length === 1 ? '' : 's'} in the last 7 days.`,
      basis: 'From the exercise you logged',
      route: '/track/exercise',
      fact: `Exercise: ${formatMinutes(total)} in total on ${ex.length} days in the last 7 days.`,
    });
  }

  // Water
  const water = week.map((d) => ms.filter((m) => m.metric === 'water' && m.local_date === d).reduce((a, m) => a + m.value, 0));
  const waterDays = water.filter((v) => v > 0).length;
  if (waterDays >= 2) {
    const hit = water.filter((v) => v >= waterGoal).length;
    out.push({
      key: 'water',
      icon: 'water-outline',
      title: 'Water',
      headline: `Goal reached ${hit} of 7 days`,
      detail: `Average ${fmtNum(avg(water.filter((v) => v > 0)) / 1000, 1)} L on days you logged (goal ${fmtNum(waterGoal / 1000, 1)} L).`,
      basis: `Based on ${waterDays} days logged in the last 7 days`,
      route: '/track/water',
      fact: `Water: daily goal of ${fmtNum(waterGoal / 1000, 1)} L reached on ${hit} of the last 7 days; logged on ${waterDays} days.`,
    });
  }

  return out;
}

// ---------------------------------------------------------------------
// Lab results over time
// ---------------------------------------------------------------------
export function labTrends(rows: LabResultRow[]): LabTrend[] {
  const groups = new Map<string, LabResultRow[]>();
  for (const r of rows) {
    const key = r.test_name.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const out: LabTrend[] = [];
  for (const [key, list] of groups) {
    const sorted = [...list].sort((a, b) => String(a.result_date ?? '').localeCompare(String(b.result_date ?? '')));
    const latest = sorted[sorted.length - 1];
    const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
    let change: string | null = null;
    if (previous && latest.value_num !== null && previous.value_num !== null && (latest.unit ?? '') === (previous.unit ?? '')) {
      const diff = Number(latest.value_num) - Number(previous.value_num);
      const dec = String(latest.value_text).includes('.') ? 2 : 0;
      change =
        Math.abs(diff) < 1e-9
          ? `same as ${previous.result_date ? shortDate(previous.result_date) : 'before'}`
          : `${diff > 0 ? 'up' : 'down'} ${fmtNum(Math.abs(diff), dec)}${latest.unit ? ` ${latest.unit}` : ''} since ${previous.result_date ? shortDate(previous.result_date) : 'the previous result'}`;
    }
    const outOfRange =
      ['high', 'low', 'abnormal'].includes(String(latest.flag)) ||
      (latest.value_num !== null && latest.ref_high !== null && Number(latest.value_num) > Number(latest.ref_high)) ||
      (latest.value_num !== null && latest.ref_low !== null && Number(latest.value_num) < Number(latest.ref_low));
    out.push({ key, name: latest.test_name, latest, previous, count: sorted.length, change, outOfRange });
  }
  // Tests with several results first, then out-of-range, then by name.
  return out.sort((a, b) => b.count - a.count || Number(b.outOfRange) - Number(a.outOfRange) || a.name.localeCompare(b.name));
}

