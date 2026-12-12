// Health timeline — one list, oldest record to today, built from what is
// already in UHP (documents, medicines, readings, health history) plus
// events the user adds by hand. Nothing is invented: every item comes from
// a saved record.

import Ionicons from '@expo/vector-icons/Ionicons';
import { friendlyDbError } from '../../lib/friendlyError';
import { supabase } from '../../lib/supabase';
import { localISO } from '../meds/schedule';
import { CATEGORIES } from '../records/types';
import { formatValue, Measurement, METRICS, MetricKey } from '../track/metrics';

export type TimelineCategory = 'records' | 'medicines' | 'measurements' | 'history';

export type EventKind = 'appointment' | 'vaccination' | 'test' | 'hospital_visit' | 'diagnosis' | 'surgery' | 'other';

export const EVENT_KINDS: { value: EventKind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'appointment', label: 'Appointment', icon: 'calendar-outline' },
  { value: 'vaccination', label: 'Vaccination', icon: 'shield-checkmark-outline' },
  { value: 'test', label: 'Test or scan', icon: 'flask-outline' },
  { value: 'hospital_visit', label: 'Hospital visit', icon: 'business-outline' },
  { value: 'diagnosis', label: 'Diagnosis', icon: 'clipboard-outline' },
  { value: 'surgery', label: 'Surgery or procedure', icon: 'cut-outline' },
  { value: 'other', label: 'Other', icon: 'ellipse-outline' },
];

export type TimelineEvent = {
  id: string;
  kind: EventKind;
  title: string;
  details: string | null;
  provider: string | null;
  occurred_on: string;
};

export type TimelineItem = {
  key: string;
  date: string; // YYYY-MM-DD
  category: TimelineCategory;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string | null;
  route?: string;
  event?: TimelineEvent;
};

const CONDITION_LABEL: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  condition: { label: 'Condition', icon: 'clipboard-outline' },
  allergy: { label: 'Allergy', icon: 'alert-circle-outline' },
  surgery: { label: 'Surgery', icon: 'cut-outline' },
  hospitalisation: { label: 'Hospital stay', icon: 'business-outline' },
};

type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function loadTimeline(): Promise<Result<TimelineItem[]>> {
  const readings: MetricKey[] = ['weight', 'blood_pressure', 'heart_rate', 'glucose', 'spo2', 'temperature'];
  const [docs, meds, ms, conds, events] = await Promise.all([
    supabase.from('documents').select('id, title, category, doc_date, provider_name, created_at').limit(1000),
    supabase.from('medications').select('id, name, strength, start_date, end_date, status').limit(500),
    supabase
      .from('measurements')
      .select('*')
      .in('metric', readings)
      .order('measured_at', { ascending: false })
      .limit(300),
    supabase.from('medical_conditions').select('id, kind, name, details, occurred_on, created_at').neq('kind', 'family_history'),
    supabase.from('timeline_events').select('*').limit(1000),
  ]);
  const firstError = [docs, meds, ms, conds, events].find((r) => r.error)?.error;
  if (firstError) return { data: null, error: friendlyDbError(firstError) };

  const today = localISO();
  const items: TimelineItem[] = [];

  for (const d of (docs.data ?? []) as { id: string; title: string; category: string; doc_date: string | null; provider_name: string | null; created_at: string }[]) {
    const cat = CATEGORIES.find((c) => c.value === d.category);
    items.push({
      key: `doc-${d.id}`,
      date: d.doc_date ?? localISO(new Date(d.created_at)),
      category: 'records',
      icon: (cat?.icon as keyof typeof Ionicons.glyphMap) ?? 'document-outline',
      title: d.title,
      subtitle: [cat?.label, d.provider_name, d.doc_date ? null : 'date uploaded'].filter(Boolean).join(' · ') || null,
      route: `/records/${d.id}`,
    });
  }

  for (const m of (meds.data ?? []) as { id: string; name: string; strength: string | null; start_date: string; end_date: string | null; status: string }[]) {
    const name = m.strength ? `${m.name} ${m.strength}` : m.name;
    items.push({
      key: `med-start-${m.id}`,
      date: m.start_date,
      category: 'medicines',
      icon: 'medkit-outline',
      title: `Started ${name}`,
      subtitle: m.status === 'active' ? null : m.status === 'paused' ? 'Paused' : 'Stopped',
      route: `/meds/${m.id}`,
    });
    if (m.end_date && m.end_date <= today) {
      items.push({
        key: `med-end-${m.id}`,
        date: m.end_date,
        category: 'medicines',
        icon: 'checkmark-done-outline',
        title: `Finished ${name}`,
        subtitle: 'End of planned course',
        route: `/meds/${m.id}`,
      });
    }
  }

  for (const raw of (ms.data ?? []) as Record<string, unknown>[]) {
    const m = { ...(raw as unknown as Measurement), value: Number(raw.value), value2: raw.value2 == null ? null : Number(raw.value2) };
    items.push({
      key: `ms-${m.id}`,
      date: m.local_date,
      category: 'measurements',
      icon: METRICS[m.metric].icon,
      title: `${METRICS[m.metric].label}: ${formatValue(m)}`,
      subtitle: 'Entered by you',
      route: `/track/${m.metric}`,
    });
  }

  for (const c of (conds.data ?? []) as { id: string; kind: string; name: string; details: string | null; occurred_on: string | null; created_at: string }[]) {
    const k = CONDITION_LABEL[c.kind] ?? { label: 'Health history', icon: 'clipboard-outline' };
    items.push({
      key: `cond-${c.id}`,
      date: c.occurred_on ?? localISO(new Date(c.created_at)),
      category: 'history',
      icon: k.icon,
      title: c.name,
      subtitle: [k.label, c.occurred_on ? null : 'date added'].filter(Boolean).join(' · '),
      route: '/account/history',
    });
  }

  for (const e of (events.data ?? []) as TimelineEvent[]) {
    const k = EVENT_KINDS.find((x) => x.value === e.kind) ?? EVENT_KINDS[EVENT_KINDS.length - 1];
    items.push({
      key: `ev-${e.id}`,
      date: e.occurred_on,
      category: 'history',
      icon: k.icon,
      title: e.title,
      subtitle: [k.label, e.provider].filter(Boolean).join(' · '),
      event: e,
    });
  }

  items.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  return { data: items, error: null };
}

export async function addEvent(e: Omit<TimelineEvent, 'id'>): Promise<string | null> {
  const { error } = await supabase.from('timeline_events').insert(e);
  return error ? friendlyDbError(error) : null;
}

export async function getEvent(id: string): Promise<TimelineEvent | null> {
  const { data } = await supabase.from('timeline_events').select('*').eq('id', id).maybeSingle();
  return (data as TimelineEvent | null) ?? null;
}

export async function updateEvent(id: string, e: Omit<TimelineEvent, 'id'>): Promise<string | null> {
  const { error } = await supabase.from('timeline_events').update(e).eq('id', id);
  return error ? friendlyDbError(error) : null;
}

export async function deleteEvent(id: string): Promise<string | null> {
  const { error } = await supabase.from('timeline_events').delete().eq('id', id);
  return error ? friendlyDbError(error) : null;
}
