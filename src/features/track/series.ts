// Turn a list of entries into chart points for Week / Month / Year.
// * Readings (BP, weight…): every entry in Week/Month, monthly average in Year.
// * Daily metrics (water, steps…): one total per day in Week/Month,
//   average per day (of days with entries) for each month in Year.
// Only real entries are used; empty days are left empty, never filled in.

import { addDays, localISO } from '../meds/schedule';
import { fromBaseUnit, Measurement, METRICS, MetricKey, toBaseUnit, Unit } from './metrics';

export type Range = 'week' | 'month' | 'year';

export const RANGES: { value: Range; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export function rangeStart(range: Range): string {
  const today = localISO();
  if (range === 'week') return addDays(today, -6);
  if (range === 'month') return addDays(today, -29);
  const [y, m] = today.split('-').map(Number);
  return localISO(new Date(y, m - 12, 1)); // first day, 11 months ago
}

export type Point = { x: number; y: number; y2?: number; label: string };
export type Series = { points: Point[]; xMin: number; xMax: number; unit: string; bars: boolean };

const dayIndex = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(new Date(y, m - 1, d).getTime() / 86400000);
};

const short = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

export function buildSeries(metric: MetricKey, entries: Measurement[], range: Range, displayUnit: Unit): Series {
  const def = METRICS[metric];
  const start = rangeStart(range);
  const today = localISO();
  const inRange = entries.filter((e) => e.local_date >= start && e.local_date <= today);
  const conv = (v: number, unit: Unit) => fromBaseUnit(metric, toBaseUnit(metric, v, unit), displayUnit);

  if (range === 'year') {
    // 12 monthly buckets
    const [y, m] = today.split('-').map(Number);
    const points: Point[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(y, m - 12 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const month = inRange.filter((e) => e.local_date.startsWith(key));
      if (!month.length) continue;
      const label = d.toLocaleDateString(undefined, { month: 'short' });
      if (def.kind === 'daily') {
        const perDay = new Map<string, number>();
        for (const e of month) perDay.set(e.local_date, (perDay.get(e.local_date) ?? 0) + conv(e.value, e.unit));
        const avg = [...perDay.values()].reduce((a, b) => a + b, 0) / perDay.size;
        points.push({ x: i, y: avg, label });
      } else {
        const avg = month.reduce((a, e) => a + conv(e.value, e.unit), 0) / month.length;
        const avg2 =
          metric === 'blood_pressure' ? month.reduce((a, e) => a + (e.value2 ?? 0), 0) / month.length : undefined;
        points.push({ x: i, y: avg, y2: avg2, label });
      }
    }
    return { points, xMin: 0, xMax: 11, unit: displayUnit, bars: def.kind === 'daily' };
  }

  const xMin = dayIndex(start);
  const xMax = dayIndex(today);

  if (def.kind === 'daily') {
    const perDay = new Map<string, number>();
    for (const e of inRange) perDay.set(e.local_date, (perDay.get(e.local_date) ?? 0) + conv(e.value, e.unit));
    const points = [...perDay.entries()]
      .map(([iso, total]) => ({ x: dayIndex(iso), y: total, label: short(iso) }))
      .sort((a, b) => a.x - b.x);
    return { points, xMin, xMax, unit: displayUnit, bars: true };
  }

  const points = inRange
    .map((e) => {
      const t = new Date(e.measured_at);
      const frac = (t.getHours() * 60 + t.getMinutes()) / 1440;
      return {
        x: dayIndex(e.local_date) + frac,
        y: conv(e.value, e.unit),
        y2: metric === 'blood_pressure' ? e.value2 ?? undefined : undefined,
        label: short(e.local_date),
      };
    })
    .sort((a, b) => a.x - b.x);
  return { points, xMin, xMax: xMax + 1, unit: displayUnit, bars: false };
}

// Simple facts about the period — average, lowest, highest. No judgement.
export function stats(series: Series): { avg: number; min: number; max: number; avg2?: number; count: number } | null {
  const ys = series.points.map((p) => p.y);
  if (!ys.length) return null;
  const y2 = series.points.map((p) => p.y2).filter((v): v is number => v !== undefined);
  return {
    avg: ys.reduce((a, b) => a + b, 0) / ys.length,
    min: Math.min(...ys),
    max: Math.max(...ys),
    avg2: y2.length ? y2.reduce((a, b) => a + b, 0) / y2.length : undefined,
    count: ys.length,
  };
}
