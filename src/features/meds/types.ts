// Medication types — mirror the "medications" and "dose_logs" tables.

export type MedForm = 'tablet' | 'capsule' | 'liquid' | 'injection' | 'drops' | 'inhaler' | 'cream' | 'other';
export type MedStatus = 'active' | 'paused' | 'stopped';
export type DoseStatus = 'taken' | 'skipped';

export type Medication = {
  id: string;
  user_id: string;
  name: string;
  strength: string | null;
  form: MedForm | null;
  dose: string | null;
  instructions: string | null;
  as_needed: boolean;
  times: string[]; // "HH:MM", local clock time
  days: number[] | null; // 1 = Sunday … 7 = Saturday; null = every day
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  reminders: boolean;
  status: MedStatus;
  source_item_id: string | null;
  document_id: string | null;
  created_at: string;
  updated_at: string;
};

// What the add / edit form saves.
export type MedInput = Pick<
  Medication,
  | 'name'
  | 'strength'
  | 'form'
  | 'dose'
  | 'instructions'
  | 'as_needed'
  | 'times'
  | 'days'
  | 'start_date'
  | 'end_date'
  | 'reminders'
> & { source_item_id?: string | null; document_id?: string | null };

export type DoseLog = {
  id: string;
  medication_id: string;
  dose_date: string;
  dose_time: string; // "HH:MM", or "as-needed-<timestamp>" for as-needed doses
  status: DoseStatus;
  logged_at: string;
};

export const FORM_OPTIONS: { value: MedForm; label: string }[] = [
  { value: 'tablet', label: 'Tablet' },
  { value: 'capsule', label: 'Capsule' },
  { value: 'liquid', label: 'Syrup / liquid' },
  { value: 'injection', label: 'Injection' },
  { value: 'drops', label: 'Drops' },
  { value: 'inhaler', label: 'Inhaler' },
  { value: 'cream', label: 'Cream' },
  { value: 'other', label: 'Other' },
];

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // index + 1 = day number
