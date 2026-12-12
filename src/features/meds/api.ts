// Medication data — reads and writes go straight to Supabase; Row-Level
// Security makes sure each user only ever touches their own rows.

import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { PrescriptionItem } from '../scanner/types';
import { DoseLog, DoseStatus, Medication, MedInput, MedStatus } from './types';

type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function listMedications(): Promise<Result<Medication[]>> {
  const { data, error } = await supabase.from('medications').select('*').order('name');
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: (data ?? []) as Medication[], error: null };
}

export async function getMedication(id: string): Promise<Result<Medication>> {
  const { data, error } = await supabase.from('medications').select('*').eq('id', id).maybeSingle();
  if (error) return { data: null, error: friendlyDbError(error) };
  if (!data) return { data: null, error: 'This medicine was not found.' };
  return { data: data as Medication, error: null };
}

export async function createMedication(input: MedInput): Promise<Result<Medication>> {
  const { data, error } = await supabase.from('medications').insert(input).select('*').single();
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: data as Medication, error: null };
}

export async function updateMedication(id: string, input: Partial<MedInput> & { status?: MedStatus }): Promise<string | null> {
  const { error } = await supabase
    .from('medications')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? friendlyDbError(error) : null;
}

export async function deleteMedication(id: string): Promise<string | null> {
  const { error } = await supabase.from('medications').delete().eq('id', id);
  return error ? friendlyDbError(error) : null;
}

// Dose logs between two local dates (inclusive)
export async function logsBetween(from: string, to: string): Promise<Result<DoseLog[]>> {
  const { data, error } = await supabase
    .from('dose_logs')
    .select('*')
    .gte('dose_date', from)
    .lte('dose_date', to);
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: (data ?? []) as DoseLog[], error: null };
}

export async function logsForMedication(medId: string, limit = 60): Promise<DoseLog[]> {
  const { data } = await supabase
    .from('dose_logs')
    .select('*')
    .eq('medication_id', medId)
    .order('dose_date', { ascending: false })
    .order('dose_time', { ascending: false })
    .limit(limit);
  return (data ?? []) as DoseLog[];
}

export async function setDoseStatus(medId: string, date: string, time: string, status: DoseStatus): Promise<string | null> {
  const { error } = await supabase
    .from('dose_logs')
    .upsert(
      { medication_id: medId, dose_date: date, dose_time: time, status, logged_at: new Date().toISOString() },
      { onConflict: 'medication_id,dose_date,dose_time' },
    );
  return error ? friendlyDbError(error) : null;
}

export async function clearDose(medId: string, date: string, time: string): Promise<string | null> {
  const { error } = await supabase
    .from('dose_logs')
    .delete()
    .eq('medication_id', medId)
    .eq('dose_date', date)
    .eq('dose_time', time);
  return error ? friendlyDbError(error) : null;
}

// Confirmed prescription medicines that are not yet in the medicine list.
export type PrescriptionChoice = PrescriptionItem & { document_title: string; document_date: string | null };

export async function prescriptionChoices(): Promise<Result<PrescriptionChoice[]>> {
  const [items, meds] = await Promise.all([
    supabase
      .from('prescription_items')
      .select('*, documents(title, doc_date)')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('medications').select('source_item_id').not('source_item_id', 'is', null),
  ]);
  if (items.error) return { data: null, error: friendlyDbError(items.error) };
  const added = new Set((meds.data ?? []).map((m: { source_item_id: string | null }) => m.source_item_id));
  const rows = (items.data ?? []) as (PrescriptionItem & { documents: { title: string; doc_date: string | null } | null })[];
  return {
    data: rows
      .filter((r) => !added.has(r.id))
      .map(({ documents, ...r }) => ({
        ...r,
        document_title: documents?.title ?? 'Prescription',
        document_date: documents?.doc_date ?? null,
      })),
    error: null,
  };
}

export async function getPrescriptionItem(id: string): Promise<PrescriptionItem | null> {
  const { data } = await supabase.from('prescription_items').select('*').eq('id', id).maybeSingle();
  return (data as PrescriptionItem | null) ?? null;
}
