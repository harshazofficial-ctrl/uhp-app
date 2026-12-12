// Health record (document) types and labels.

export type DocCategory = 'lab_report' | 'prescription' | 'imaging' | 'consultation' | 'other';
export type DocMime = 'image/jpeg' | 'image/png' | 'image/heic' | 'application/pdf';

export type HealthDocument = {
  id: string;
  user_id: string;
  category: DocCategory;
  title: string;
  doc_date: string | null; // YYYY-MM-DD
  provider_name: string | null;
  doctor_name: string | null;
  department: string | null;
  notes: string | null;
  storage_path: string;
  mime_type: DocMime;
  size_bytes: number | null;
  page_count: number;
  status: 'uploaded' | 'processing' | 'needs_review' | 'confirmed';
  source?: 'manual' | 'gallery' | 'files';
  source_ref?: string | null;
  created_at: string;
  updated_at: string;
};

export type DocDetails = Pick<
  HealthDocument,
  'category' | 'title' | 'doc_date' | 'provider_name' | 'doctor_name' | 'department' | 'notes'
>;

// A file the user picked, before it is uploaded
export type PickedFile = {
  uri: string;
  name: string;
  mimeType: DocMime;
  size: number | null;
};

export const CATEGORIES: { value: DocCategory; label: string; icon: string; hint: string }[] = [
  { value: 'lab_report', label: 'Lab report', icon: 'flask-outline', hint: 'Blood tests, thyroid, vitamins' },
  { value: 'prescription', label: 'Prescription', icon: 'document-text-outline', hint: 'Doctor, medicines, dosage' },
  { value: 'imaging', label: 'Imaging', icon: 'scan-outline', hint: 'X-ray, MRI, CT, ultrasound' },
  { value: 'consultation', label: 'Consultation', icon: 'people-outline', hint: 'Visit notes, discharge summary' },
  { value: 'other', label: 'Other', icon: 'folder-outline', hint: 'Insurance, certificates, anything else' },
];

export function categoryLabel(c: DocCategory): string {
  return CATEGORIES.find((x) => x.value === c)?.label ?? 'Other';
}

export function categoryIcon(c: DocCategory): string {
  return CATEGORIES.find((x) => x.value === c)?.icon ?? 'folder-outline';
}

export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB, matches the storage bucket limit
