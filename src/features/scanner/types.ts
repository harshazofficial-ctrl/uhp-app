// What the AI scanner returns (a DRAFT — always checked by the user).

export type ScanMedicine = {
  name: string;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
};

export type LabFlag = 'low' | 'normal' | 'high' | 'abnormal' | 'unknown';

export type ScanLabResult = {
  test_name: string;
  value: string;
  unit: string | null;
  reference_range: string | null;
  ref_low: number | null;
  ref_high: number | null;
  flag: LabFlag;
};

export type ScanResult = {
  document_type: 'prescription' | 'lab_report' | 'imaging' | 'consultation' | 'other' | 'unreadable';
  title: string;
  document_date: string | null;
  patient_name: string | null;
  provider_name: string | null;
  doctor_name: string | null;
  department: string | null;
  medicines: ScanMedicine[];
  follow_up_date: string | null;
  lab_results: ScanLabResult[];
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
};

export type Extraction = {
  id: string;
  document_id: string;
  provider: string;
  model: string;
  status: 'needs_review' | 'confirmed' | 'discarded';
  result: ScanResult;
  created_at: string;
};

// Values the user has confirmed (saved by confirm_extraction)
export type PrescriptionItem = ScanMedicine & { id: string; document_id: string };

export type LabResultRow = {
  id: string;
  document_id: string;
  test_name: string;
  value_text: string;
  value_num: number | null;
  unit: string | null;
  ref_text: string | null;
  ref_low: number | null;
  ref_high: number | null;
  flag: LabFlag | null;
  result_date: string | null;
};
