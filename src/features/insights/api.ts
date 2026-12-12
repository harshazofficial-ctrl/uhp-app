// Insights data — loads the user's own entries for the calculations, and
// talks to the health-explain function for AI explanations / summaries.

import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { addDays, localISO } from '../meds/schedule';
import { DoseLog, Medication } from '../meds/types';
import { LabResultRow } from '../scanner/types';
import { Measurement } from '../track/metrics';

export type Attention = 'routine' | 'discuss_with_doctor' | 'contact_doctor_soon';

export type LabExplanation = {
  what_it_measures: string;
  your_result: string;
  reference_range: string;
  comparison: string | null;
  plain_summary: string;
  questions_for_doctor: string[];
  attention: Attention;
  attention_reason: string;
  out_of_range: boolean;
};

export type AiSummary = {
  points: string[];
  encouragement: string;
  questions_for_doctor: string[];
  attention: Attention;
  attention_reason: string;
};

type Result<T> = { data: T; error: null } | { data: null; error: string };

export type InsightData = {
  meds: Medication[];
  logs: DoseLog[];
  measurements: Measurement[];
  labs: LabResultRow[];
};

export async function loadInsightData(): Promise<Result<InsightData>> {
  const today = localISO();
  const [meds, logs, ms, labs] = await Promise.all([
    supabase.from('medications').select('*'),
    supabase.from('dose_logs').select('*').gte('dose_date', addDays(today, -30)),
    supabase.from('measurements').select('*').gte('local_date', addDays(today, -60)).limit(5000),
    supabase.from('lab_results').select('*').limit(2000),
  ]);
  const err = [meds, logs, ms, labs].find((r) => r.error)?.error;
  if (err) return { data: null, error: friendlyDbError(err) };
  return {
    data: {
      meds: (meds.data ?? []) as Medication[],
      logs: (logs.data ?? []) as DoseLog[],
      measurements: ((ms.data ?? []) as Record<string, unknown>[]).map((r) => ({
        ...(r as unknown as Measurement),
        value: Number(r.value),
        value2: r.value2 == null ? null : Number(r.value2),
      })),
      labs: ((labs.data ?? []) as Record<string, unknown>[]).map((r) => ({
        ...(r as unknown as LabResultRow),
        value_num: r.value_num == null ? null : Number(r.value_num),
        ref_low: r.ref_low == null ? null : Number(r.ref_low),
        ref_high: r.ref_high == null ? null : Number(r.ref_high),
      })),
    },
    error: null,
  };
}

export async function labResultsFor(testName: string): Promise<LabResultRow[]> {
  const { data } = await supabase
    .from('lab_results')
    .select('*')
    .ilike('test_name', testName.replace(/[%_\\]/g, (c) => `\\${c}`))
    .order('result_date', { ascending: true });
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    ...(r as unknown as LabResultRow),
    value_num: r.value_num == null ? null : Number(r.value_num),
    ref_low: r.ref_low == null ? null : Number(r.ref_low),
    ref_high: r.ref_high == null ? null : Number(r.ref_high),
  }));
}

// A saved explanation, if it is still based on the latest result.
export async function savedExplanation(
  testName: string,
  latestResultId: string,
): Promise<{ content: LabExplanation; created_at: string } | null> {
  const { data } = await supabase
    .from('lab_explanations')
    .select('content, latest_result_id, created_at')
    .eq('test_key', testName.trim().toLowerCase())
    .maybeSingle();
  if (!data || data.latest_result_id !== latestResultId) return null;
  return { content: data.content as LabExplanation, created_at: data.created_at as string };
}

async function invoke<T>(body: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await supabase.functions.invoke('health-explain', { body });
  if (error) {
    let message = 'The explanation could not be created. Please try again.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const b = await ctx.json();
        if (b?.message) message = b.message;
      }
    } catch {
      // keep default
    }
    return { data: null, error: message };
  }
  return { data: data as T, error: null };
}

export async function explainLab(testName: string): Promise<Result<LabExplanation>> {
  const r = await invoke<{ explanation: LabExplanation }>({ mode: 'lab', test_name: testName });
  return r.error !== null ? r : { data: r.data.explanation, error: null };
}

export async function summarise(facts: string[]): Promise<Result<AiSummary>> {
  const r = await invoke<{ summary: AiSummary }>({ mode: 'summary', facts });
  return r.error !== null ? r : { data: r.data.summary, error: null };
}
