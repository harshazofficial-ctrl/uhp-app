// The record details form (category, title, date, hospital, doctor,
// department, notes). Shared by "add new" and "edit".

import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { ChipGroup } from '../../components/ChipGroup';
import { TextField } from '../../components/TextField';
import { colors, space } from '../../design/tokens';
import { checkPastDate } from '../../lib/dates';
import { CATEGORIES, DocCategory, DocDetails } from './types';

type Props = {
  initial: Partial<DocDetails>;
  submitLabel: string;
  onSubmit: (details: DocDetails) => Promise<string | null>; // returns an error message or null
  onCancel?: () => void;
};

const today = () => new Date().toISOString().slice(0, 10);

export function DetailsForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [category, setCategory] = useState<DocCategory>(initial.category ?? 'lab_report');
  const [title, setTitle] = useState(initial.title ?? '');
  const [date, setDate] = useState(initial.doc_date ?? today());
  const [provider, setProvider] = useState(initial.provider_name ?? '');
  const [doctor, setDoctor] = useState(initial.doctor_name ?? '');
  const [department, setDepartment] = useState(initial.department ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setFormError(null);
    const next = {
      title: title.trim() ? null : 'Please give this record a name, e.g. "Thyroid test".',
      date: checkPastDate(date, 'Date'),
    };
    setErrors(next);
    if (next.title || next.date) return;
    setSaving(true);
    const err = await onSubmit({
      category,
      title: title.trim().slice(0, 200),
      doc_date: date.trim() || null,
      provider_name: provider.trim() || null,
      doctor_name: doctor.trim() || null,
      department: department.trim() || null,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (err) setFormError(err);
  };

  return (
    <View style={{ gap: space.lg }}>
      <ChipGroup
        label="Type of record"
        options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
        value={category}
        onChange={(v) => v && setCategory(v)}
        allowClear={false}
      />
      <TextField label="Name" value={title} onChangeText={setTitle} error={errors.title} placeholder="e.g. Complete blood count" />
      <TextField
        label="Date on the document (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        error={errors.date}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      <TextField label="Hospital, clinic or lab (optional)" value={provider} onChangeText={setProvider} placeholder="e.g. Apollo Diagnostics" />
      <TextField label="Doctor (optional)" value={doctor} onChangeText={setDoctor} placeholder="e.g. Dr. Rao" />
      <TextField label="Department (optional)" value={department} onChangeText={setDepartment} placeholder="e.g. Cardiology" />
      <TextField
        label="Notes (optional)"
        value={notes}
        onChangeText={setNotes}
        multiline
        style={{ minHeight: 90, paddingTop: 14, textAlignVertical: 'top' }}
      />
      {formError ? (
        <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}
      <Button title={submitLabel} onPress={submit} loading={saving} />
      {onCancel ? <Button title="Cancel" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}
