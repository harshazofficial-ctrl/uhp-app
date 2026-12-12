// Measurement data — straight to Supabase; Row-Level Security keeps each
// user's numbers private to them.

import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { addDays, localISO } from '../meds/schedule';
import { Measurement, MetricKey, Unit } from './metrics';

type Result<T> = { data: T; error: null } | { data: null; error: string };

export type NewMeasurement = {
  metric: MetricKey;
  value: number;
  value2?: number | null;
  unit: Unit;
  context?: string | null;
  note?: string | null;
  when?: Date; // defaults to now
};

export async function addMeasurement(m: NewMeasurement): Promise<Result<Measurement>> {
  const when = m.when ?? new Date();
  const { data, error } = await supabase
    .from('measurements')
    .insert({
      metric: m.metric,
      value: m.value,
      value2: m.value2 ?? null,
      unit: m.unit,
      context: m.context ?? null,
      note: m.note ?? null,
      measured_at: when.toISOString(),
      local_date: localISO(when),
      source: 'manual',
    })
    .select('*')
    .single();
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: toMeasurement(data), error: null };
}

export async function getMeasurement(id: string): Promise<Result<Measurement>> {
  const { data, error } = await supabase.from('measurements').select('*').eq('id', id).maybeSingle();
  if (error) return { data: null, error: friendlyDbError(error) };
  if (!data) return { data: null, error: 'This entry was not found.' };
  return { data: toMeasurement(data), error: null };
}

export async function updateMeasurement(id: string, m: Omit<NewMeasurement, 'metric'>): Promise<string | null> {
  const when = m.when ?? new Date();
  const { error } = await supabase
    .from('measurements')
    .update({
      value: m.value,
      value2: m.value2 ?? null,
      unit: m.unit,
      context: m.context ?? null,
      note: m.note ?? null,
      measured_at: when.toISOString(),
      local_date: localISO(when),
    })
    .eq('id', id);
  return error ? friendlyDbError(error) : null;
}

export async function deleteMeasurement(id: string): Promise<string | null> {
  const { error } = await supabase.from('measurements').delete().eq('id', id);
  return error ? friendlyDbError(error) : null;
}

// Postgres "numeric" can arrive as a string — make sure we have numbers.
function toMeasurement(row: Record<string, unknown>): Measurement {
  return {
    ...(row as unknown as Measurement),
    value: Number(row.value),
    value2: row.value2 === null || row.value2 === undefined ? null : Number(row.value2),
  };
}

// Entries for one metric from a local date onwards (newest first).
export async function listMeasurements(metric: MetricKey, fromDate: string, limit = 2000): Promise<Result<Measurement[]>> {
  const { data, error } = await supabase
    .from('measurements')
    .select('*')
    .eq('metric', metric)
    .gte('local_date', fromDate)
    .order('measured_at', { ascending: false })
    .limit(limit);
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: (data ?? []).map(toMeasurement), error: null };
}

// The latest reading for each metric, and today's totals for daily metrics.
export type Overview = {
  latest: Partial<Record<MetricKey, Measurement>>;
  today: Partial<Record<MetricKey, number>>; // summed value (ml, steps, min)
};

export async function overview(): Promise<Result<Overview>> {
  const today = localISO();
  const [recent, todays] = await Promise.all([
    supabase
      .from('measurements')
      .select('*')
      .in('metric', ['weight', 'blood_pressure', 'heart_rate', 'glucose', 'spo2', 'temperature', 'sleep', 'steps', 'exercise', 'water'])
      .gte('local_date', addDays(today, -365))
      .order('measured_at', { ascending: false })
      .limit(1000),
    supabase.from('measurements').select('metric, value').eq('local_date', today),
  ]);
  if (recent.error) return { data: null, error: friendlyDbError(recent.error) };
  if (todays.error) return { data: null, error: friendlyDbError(todays.error) };

  const latest: Overview['latest'] = {};
  for (const row of (recent.data ?? []).map(toMeasurement)) {
    if (!latest[row.metric]) latest[row.metric] = row;
  }
  const totals: Overview['today'] = {};
  for (const row of (todays.data ?? []) as { metric: MetricKey; value: unknown }[]) {
    totals[row.metric] = (totals[row.metric] ?? 0) + Number(row.value);
  }
  return { data: { latest, today: totals }, error: null };
}

export async function waterToday(): Promise<Result<Measurement[]>> {
  const { data, error } = await supabase
    .from('measurements')
    .select('*')
    .eq('metric', 'water')
    .eq('local_date', localISO())
    .order('measured_at', { ascending: false });
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: (data ?? []).map(toMeasurement), error: null };
}
