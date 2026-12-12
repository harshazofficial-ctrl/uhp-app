// Shapes of the rows stored in the database (see supabase/migrations).

export type Gender = 'female' | 'male' | 'other' | 'prefer_not';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';

export type Profile = {
  id: string;
  full_name: string;
  date_of_birth: string | null; // YYYY-MM-DD
  gender: Gender | null;
  blood_group: BloodGroup | null;
  height_cm: number | null;
  weight_kg: number | null;
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  emergency_notes: string | null;
  units: 'metric' | 'imperial';
  language: string;
  water_goal_ml: number;
  created_at: string;
  updated_at: string;
};

// Fields the user is allowed to change from the app
export type ProfilePatch = Partial<
  Pick<
    Profile,
    | 'full_name'
    | 'date_of_birth'
    | 'gender'
    | 'blood_group'
    | 'height_cm'
    | 'weight_kg'
    | 'phone'
    | 'emergency_contact_name'
    | 'emergency_contact_phone'
    | 'emergency_contact_relation'
    | 'emergency_notes'
    | 'water_goal_ml'
  >
>;

export type ConditionKind = 'condition' | 'allergy' | 'surgery' | 'family_history' | 'hospitalisation';

export type MedicalCondition = {
  id: string;
  user_id: string;
  kind: ConditionKind;
  name: string;
  details: string | null;
  occurred_on: string | null;
  status: 'active' | 'resolved' | null;
  severity: 'mild' | 'moderate' | 'severe' | null;
  created_at: string;
};

export type NewCondition = Pick<MedicalCondition, 'kind' | 'name'> &
  Partial<Pick<MedicalCondition, 'details' | 'occurred_on' | 'status' | 'severity'>>;

export type ConsentType = 'terms_privacy' | 'ai_processing' | 'reminders' | 'gallery_scan';

// Bump this when the consent wording changes; users are asked again.
export const CONSENT_VERSION = 'v1';

export const KIND_LABELS: Record<ConditionKind, { title: string; singular: string; icon: string }> = {
  condition: { title: 'Conditions', singular: 'condition', icon: 'fitness-outline' },
  allergy: { title: 'Allergies', singular: 'allergy', icon: 'alert-circle-outline' },
  surgery: { title: 'Surgeries', singular: 'surgery', icon: 'bandage-outline' },
  family_history: { title: 'Family history', singular: 'family history item', icon: 'people-outline' },
  hospitalisation: { title: 'Hospital stays', singular: 'hospital stay', icon: 'business-outline' },
};
