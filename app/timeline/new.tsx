// Add an event to the health timeline (appointment, vaccination, test…),
// or edit one with ?id=<event>. Future dates are allowed, so upcoming
// appointments can be noted.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { TextField } from '../../src/components/TextField';
import { colors, space } from '../../src/design/tokens';
import { localISO } from '../../src/features/meds/schedule';
import { addEvent, EVENT_KINDS, EventKind, getEvent, updateEvent } from '../../src/features/timeline/api';
import { isValidISODate } from '../../src/lib/dates';

export default function NewEvent() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [loaded, setLoaded] = useState(!id);
  const [kind, setKind] = useState<EventKind | null>('appointment');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(localISO());
  const [provider, setProvider] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    getEvent(id).then((e) => {
      if (e) {
        setKind(e.kind);
        setTitle(e.title);
        setDate(e.occurred_on);
        setProvider(e.provider ?? '');
        setDetails(e.details ?? '');
      }
      setLoaded(true);
    });
  }, [id]);

  async function save() {
    const e: Record<string, string> = {};
    if (!kind) e.kind = 'Choose a type.';
    if (!title.trim()) e.title = 'Enter a short title.';
    if (!isValidISODate(date)) e.date = 'Use the format YYYY-MM-DD.';
    else if (date < '1900-01-01') e.date = 'Enter a date after 1900.';
    setErrors(e);
    if (Object.keys(e).length || !kind) return;
    setSaving(true);
    const fields = {
      kind,
      title: title.trim(),
      occurred_on: date,
      provider: provider.trim() || null,
      details: details.trim() || null,
    };
    const err = id ? await updateEvent(id, fields) : await addEvent(fields);
    setSaving(false);
    if (err) Alert.alert('Not saved', err);
    else router.back();
  }

  return (
    <Screen>
      <ScreenHeader
        title={id ? 'Edit event' : 'Add an event'}
        subtitle={id ? undefined : 'Something from your health history, or an upcoming appointment.'}
      />
      {!loaded ? <ActivityIndicator color={colors.accent} /> : (
      <View style={{ gap: space.lg }}>
        <ChipGroup label="Type" options={EVENT_KINDS.map((k) => ({ value: k.value, label: k.label }))} value={kind} onChange={setKind} />
        {errors.kind ? <AppText variant="caption" color={colors.critical}>{errors.kind}</AppText> : null}
        <TextField label="Title *" value={title} onChangeText={setTitle} placeholder="e.g. Eye check-up, Flu vaccine" maxLength={200} error={errors.title} />
        <TextField label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} keyboardType="numbers-and-punctuation" error={errors.date} />
        <TextField label="Doctor, hospital or clinic" value={provider} onChangeText={setProvider} maxLength={200} />
        <TextField
          label="Details"
          value={details}
          onChangeText={setDetails}
          placeholder="Anything worth remembering"
          maxLength={1000}
          multiline
          style={{ minHeight: 88, paddingTop: space.md }}
        />
        <Button title={id ? 'Save changes' : 'Save event'} icon="checkmark" onPress={save} loading={saving} />
      </View>
      )}
    </Screen>
  );
}
