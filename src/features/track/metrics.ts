// What can be tracked, in which units, and how each one is shown.
// Ranges here only catch typing mistakes (they match the database checks);
// they say nothing about what is healthy.

import Ionicons from '@expo/vector-icons/Ionicons';

export type MetricKey =
  | 'weight'
  | 'blood_pressure'
  | 'heart_rate'
  | 'glucose'
  | 'spo2'
  | 'temperature'
  | 'water'
  | 'steps'
  | 'sleep'
  | 'exercise';

export type Unit = 'kg' | 'mmHg' | 'bpm' | 'mg/dL' | 'mmol/L' | '%' | 'C' | 'F' | 'ml' | 'steps' | 'min';

export type Measurement = {
  id: string;
  metric: MetricKey;
  value: number;
  value2: number | null;
  unit: Unit;
  context: string | null;
  measured_at: string;
  local_date: string;
  note: string | null;
  source: 'manual' | 'device' | 'document';
  created_at: string;
};

export type MetricDef = {
  key: MetricKey;
  label: string;
  short: string;
  icon: keyof typeof Ionicons.glyphMap;
  units: { unit: Unit; label: string; min: number; max: number; decimals: number }[];
  kind: 'reading' | 'daily'; // daily = add up all entries for the day (water, steps…)
  contexts?: { value: string; label: string }[];
  group: 'vitals' | 'body' | 'daily';
  help?: string;
};

export const METRICS: Record<MetricKey, MetricDef> = {
  weight: {
    key: 'weight',
    label: 'Weight',
    short: 'Weight',
    icon: 'barbell-outline',
    units: [{ unit: 'kg', label: 'kg', min: 1, max: 400, decimals: 1 }],
    kind: 'reading',
    group: 'body',
    help: 'BMI is worked out from your weight and the height in your profile.',
  },
  blood_pressure: {
    key: 'blood_pressure',
    label: 'Blood pressure',
    short: 'BP',
    icon: 'speedometer-outline',
    units: [{ unit: 'mmHg', label: 'mmHg', min: 40, max: 300, decimals: 0 }],
    kind: 'reading',
    group: 'vitals',
    contexts: [
      { value: 'resting', label: 'Resting' },
      { value: 'morning', label: 'Morning' },
      { value: 'evening', label: 'Evening' },
      { value: 'after_activity', label: 'After activity' },
    ],
    help: 'Enter the top number (systolic) and the bottom number (diastolic).',
  },
  heart_rate: {
    key: 'heart_rate',
    label: 'Heart rate',
    short: 'Heart rate',
    icon: 'heart-outline',
    units: [{ unit: 'bpm', label: 'beats per minute', min: 20, max: 250, decimals: 0 }],
    kind: 'reading',
    group: 'vitals',
    contexts: [
      { value: 'resting', label: 'Resting' },
      { value: 'after_activity', label: 'After activity' },
    ],
  },
  glucose: {
    key: 'glucose',
    label: 'Blood glucose',
    short: 'Glucose',
    icon: 'eyedrop-outline',
    units: [
      { unit: 'mg/dL', label: 'mg/dL', min: 10, max: 1000, decimals: 0 },
      { unit: 'mmol/L', label: 'mmol/L', min: 0.5, max: 55, decimals: 1 },
    ],
    kind: 'reading',
    group: 'vitals',
    contexts: [
      { value: 'fasting', label: 'Fasting' },
      { value: 'before_meal', label: 'Before a meal' },
      { value: 'after_meal', label: 'After a meal' },
      { value: 'bedtime', label: 'Bedtime' },
      { value: 'random', label: 'Random' },
    ],
    help: 'India usually uses mg/dL; the UK usually uses mmol/L. Use the unit on your meter.',
  },
  spo2: {
    key: 'spo2',
    label: 'Oxygen saturation',
    short: 'SpO₂',
    icon: 'fitness-outline',
    units: [{ unit: '%', label: '%', min: 50, max: 100, decimals: 0 }],
    kind: 'reading',
    group: 'vitals',
    contexts: [
      { value: 'resting', label: 'Resting' },
      { value: 'after_activity', label: 'After activity' },
    ],
  },
  temperature: {
    key: 'temperature',
    label: 'Body temperature',
    short: 'Temperature',
    icon: 'thermometer-outline',
    units: [
      { unit: 'C', label: '°C', min: 30, max: 45, decimals: 1 },
      { unit: 'F', label: '°F', min: 86, max: 113, decimals: 1 },
    ],
    kind: 'reading',
    group: 'vitals',
  },
  water: {
    key: 'water',
    label: 'Water',
    short: 'Water',
    icon: 'water-outline',
    units: [{ unit: 'ml', label: 'ml', min: 10, max: 5000, decimals: 0 }],
    kind: 'daily',
    group: 'daily',
  },
  steps: {
    key: 'steps',
    label: 'Steps',
    short: 'Steps',
    icon: 'footsteps-outline',
    units: [{ unit: 'steps', label: 'steps', min: 1, max: 150000, decimals: 0 }],
    kind: 'daily',
    group: 'daily',
    help: 'Copy the number from your phone or watch. Automatic import from Apple Health comes in a later version.',
  },
  sleep: {
    key: 'sleep',
    label: 'Sleep',
    short: 'Sleep',
    icon: 'moon-outline',
    units: [{ unit: 'min', label: 'minutes', min: 10, max: 1440, decimals: 0 }],
    kind: 'daily',
    group: 'daily',
    help: 'Record sleep on the day you woke up.',
  },
  exercise: {
    key: 'exercise',
    label: 'Exercise',
    short: 'Exercise',
    icon: 'bicycle-outline',
    units: [{ unit: 'min', label: 'minutes', min: 1, max: 1440, decimals: 0 }],
    kind: 'daily',
    group: 'daily',
    contexts: [
      { value: 'walk', label: 'Walk' },
      { value: 'run', label: 'Run' },
      { value: 'gym', label: 'Gym' },
      { value: 'yoga', label: 'Yoga' },
      { value: 'cycling', label: 'Cycling' },
      { value: 'sport', label: 'Sport' },
      { value: 'other', label: 'Other' },
    ],
  },
};

export const METRIC_ORDER: MetricKey[] = [
  'blood_pressure',
  'heart_rate',
  'glucose',
  'spo2',
  'temperature',
  'weight',
  'water',
  'steps',
  'sleep',
  'exercise',
];

export function isMetricKey(v: unknown): v is MetricKey {
  return typeof v === 'string' && v in METRICS;
}

export function unitLabel(unit: Unit): string {
  return unit === 'C' ? '°C' : unit === 'F' ? '°F' : unit;
}

export function contextLabel(metric: MetricKey, context: string | null): string | null {
  if (!context) return null;
  return METRICS[metric].contexts?.find((c) => c.value === context)?.label ?? context;
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const num = (v: number, decimals: number) =>
  v.toLocaleString(undefined, { maximumFractionDigits: decimals, minimumFractionDigits: 0 });

// "128/82 mmHg", "7.2 mmol/L", "1.5 L", "7 h 30 min"
export function formatValue(m: Pick<Measurement, 'metric' | 'value' | 'value2' | 'unit'>): string {
  const def = METRICS[m.metric];
  const u = def.units.find((x) => x.unit === m.unit) ?? def.units[0];
  if (m.metric === 'blood_pressure') return `${num(m.value, 0)}/${num(m.value2 ?? 0, 0)} mmHg`;
  if (m.metric === 'sleep' || m.metric === 'exercise') return formatMinutes(m.value);
  if (m.metric === 'water') return m.value >= 1000 ? `${num(m.value / 1000, 2)} L` : `${num(m.value, 0)} ml`;
  if (m.metric === 'steps') return `${num(m.value, 0)} steps`;
  return `${num(m.value, u.decimals)} ${unitLabel(m.unit)}`;
}

// Convert to the metric's first unit so charts can mix entries.
export function toBaseUnit(metric: MetricKey, value: number, unit: Unit): number {
  if (metric === 'glucose' && unit === 'mmol/L') return value * 18.016;
  if (metric === 'temperature' && unit === 'F') return ((value - 32) * 5) / 9;
  return value;
}

export function fromBaseUnit(metric: MetricKey, value: number, unit: Unit): number {
  if (metric === 'glucose' && unit === 'mmol/L') return value / 18.016;
  if (metric === 'temperature' && unit === 'F') return (value * 9) / 5 + 32;
  return value;
}

// BMI from weight (kg) and height (cm). WHO adult categories.
export function bmi(weightKg: number, heightCm: number | null | undefined): { value: number; label: string } | null {
  if (!heightCm || heightCm < 50) return null;
  const v = weightKg / Math.pow(heightCm / 100, 2);
  if (!isFinite(v)) return null;
  const label =
    v < 18.5 ? 'Underweight range' : v < 25 ? 'Healthy weight range' : v < 30 ? 'Overweight range' : 'Obesity range';
  return { value: Math.round(v * 10) / 10, label };
}
