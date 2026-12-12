// Records API — every call goes through Supabase with the signed-in user's
// session, so Row-Level Security and storage policies apply. Files live in
// the PRIVATE "documents" bucket at  <user id>/<document id>/<file name>.

import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { uuidv4 } from '../../lib/uuid';
import { DocDetails, HealthDocument, MAX_FILE_BYTES, PickedFile } from './types';

const BUCKET = 'documents';

type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function listDocuments(): Promise<Result<HealthDocument[]>> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .order('doc_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: (data ?? []) as HealthDocument[], error: null };
}

export async function getDocument(id: string): Promise<Result<HealthDocument>> {
  const { data, error } = await supabase.from('documents').select('*').eq('id', id).maybeSingle();
  if (error) return { data: null, error: friendlyDbError(error) };
  if (!data) return { data: null, error: 'This record was not found. It may have been deleted.' };
  return { data: data as HealthDocument, error: null };
}

// Keep file names simple and safe for storage paths
function safeFileName(name: string, mime: string): string {
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/heic' ? 'heic' : 'jpg';
  const base = name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${base || 'document'}.${ext}`;
}

async function readFile(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  return await response.arrayBuffer();
}

// Upload the file, then save its details. If saving fails, the uploaded
// file is removed again so no orphan files are left behind.
export async function createDocument(
  userId: string,
  file: PickedFile,
  details: DocDetails,
  origin: { source: 'manual' | 'gallery' | 'files'; sourceRef?: string | null } = { source: 'manual' },
): Promise<Result<HealthDocument>> {
  if (file.size !== null && file.size > MAX_FILE_BYTES) {
    return { data: null, error: 'This file is larger than 20 MB. Please choose a smaller file.' };
  }

  const id = uuidv4();
  const path = `${userId}/${id}/${safeFileName(file.name, file.mimeType)}`;

  let bytes: ArrayBuffer;
  try {
    bytes = await readFile(file.uri);
  } catch {
    return { data: null, error: 'Could not read the file from your phone. Please try again.' };
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { data: null, error: 'This file is larger than 20 MB. Please choose a smaller file.' };
  }

  const upload = await supabase.storage.from(BUCKET).upload(path, bytes, {
    contentType: file.mimeType,
    upsert: false,
  });
  if (upload.error) {
    const m = upload.error.message.toLowerCase();
    if (m.includes('mime') || m.includes('type')) return { data: null, error: 'Only photos (JPG, PNG, HEIC) and PDFs can be uploaded.' };
    if (m.includes('size') || m.includes('large')) return { data: null, error: 'This file is larger than 20 MB.' };
    return { data: null, error: friendlyDbError(upload.error) };
  }

  const { data, error } = await supabase
    .from('documents')
    .insert({
      id,
      ...details,
      storage_path: path,
      mime_type: file.mimeType,
      size_bytes: bytes.byteLength,
      source: origin.source,
      source_ref: origin.sourceRef ?? null,
    })
    .select('*')
    .single();

  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    if (error.code === '23505') return { data: null, error: 'already_imported' };
    return { data: null, error: friendlyDbError(error) };
  }
  return { data: data as HealthDocument, error: null };
}

// Which gallery photos / files were already imported (to skip duplicates)
export async function importedSourceRefs(): Promise<Set<string>> {
  const { data } = await supabase.from('documents').select('source_ref').not('source_ref', 'is', null);
  return new Set(((data ?? []) as { source_ref: string }[]).map((r) => r.source_ref));
}

export async function updateDocument(id: string, details: Partial<DocDetails>): Promise<Result<HealthDocument>> {
  const { data, error } = await supabase.from('documents').update(details).eq('id', id).select('*').single();
  if (error) return { data: null, error: friendlyDbError(error) };
  return { data: data as HealthDocument, error: null };
}

// Deletes the file first, then the record.
export async function deleteDocument(doc: HealthDocument): Promise<string | null> {
  const removed = await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  if (removed.error) return friendlyDbError(removed.error);
  const { error } = await supabase.from('documents').delete().eq('id', doc.id);
  if (error) return friendlyDbError(error);
  return null;
}

// A temporary private link (5 minutes) to view a file. Links expire, so a
// leaked link stops working quickly.
export async function getViewUrl(path: string): Promise<Result<string>> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return { data: null, error: 'Could not open this file. Please try again.' };
  return { data: data.signedUrl, error: null };
}
