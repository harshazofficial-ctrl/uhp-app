// Scanner API. The AI call happens on the server (Edge Function
// "process-document"); the app never sees the AI key.

import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { DocDetails } from '../records/types';
import { Extraction, LabResultRow, PrescriptionItem, ScanLabResult, ScanMedicine } from './types';

type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function runScan(documentId: string): Promise<Result<{ extractionId: string }>> {
  const { data, error } = await supabase.functions.invoke('process-document', { body: { document_id: documentId } });
  if (error) {
    // The server sends a friendly "message" with every error.
    let message = 'The document could not be read. Please try again.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const body = await ctx.json();
        if (typeof body?.message === 'string') message = body.message;
      }
    } catch {
      // keep default message
    }
    if (String(error.message ?? '').toLowerCase().includes('network')) message = 'No internet connection. Please try again.';
    return { data: null, error: message };
  }
  if (!data?.extraction_id) return { data: null, error: 'The document could not be read. Please try again.' };
  return { data: { extractionId: data.extraction_id as string }, error: null };
}

export async function getExtraction(id: string): Promise<Result<Extraction>> {
  const { data, error } = await supabase.from('ai_extractions').select('*').eq('id', id).maybeSingle();
  if (error) return { data: null, error: friendlyDbError(error) };
  if (!data) return { data: null, error: 'This scan was not found.' };
  return { data: data as Extraction, error: null };
}

export async function getPendingExtraction(documentId: string): Promise<Extraction | null> {
  const { data } = await supabase
    .from('ai_extractions')
    .select('*')
    .eq('document_id', documentId)
    .eq('status', 'needs_review')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Extraction | null) ?? null;
}

export async function getConfirmedValues(documentId: string) {
  const [meds, labs] = await Promise.all([
    supabase.from('prescription_items').select('*').eq('document_id', documentId).order('created_at'),
    supabase.from('lab_results').select('*').eq('document_id', documentId).order('created_at'),
  ]);
  return {
    medicines: (meds.data ?? []) as PrescriptionItem[],
    labResults: (labs.data ?? []) as LabResultRow[],
  };
}

function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export async function confirmExtraction(
  extractionId: string,
  details: DocDetails,
  medicines: ScanMedicine[],
  results: ScanLabResult[],
): Promise<string | null> {
  const { error } = await supabase.rpc('confirm_extraction', {
    p_extraction_id: extractionId,
    p_details: details,
    p_medicines: medicines,
    p_results: results.map((r) => ({
      test_name: r.test_name,
      value_text: r.value,
      value_num: parseNumber(r.value),
      unit: r.unit,
      ref_text: r.reference_range,
      ref_low: r.ref_low,
      ref_high: r.ref_high,
      flag: r.flag,
    })),
  });
  return error ? friendlyDbError(error) : null;
}

export async function discardExtraction(extraction: Extraction): Promise<string | null> {
  const { error } = await supabase
    .from('ai_extractions')
    .update({ status: 'discarded', reviewed_at: new Date().toISOString() })
    .eq('id', extraction.id);
  if (error) return friendlyDbError(error);
  await supabase.from('documents').update({ status: 'uploaded' }).eq('id', extraction.document_id).eq('status', 'needs_review');
  return null;
}
