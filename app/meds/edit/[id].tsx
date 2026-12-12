// Edit a medicine.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { AppText } from '../../../src/components/AppText';
import { Screen } from '../../../src/components/Screen';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { colors } from '../../../src/design/tokens';
import { getMedication, updateMedication } from '../../../src/features/meds/api';
import { MedForm } from '../../../src/features/meds/MedForm';
import { Medication, MedInput } from '../../../src/features/meds/types';
import { applyReminders } from '../../../src/features/meds/useMeds';

export default function EditMedicine() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [med, setMed] = useState<Medication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMedication(id).then((r) => (r.error !== null ? setError(r.error) : setMed(r.data)));
  }, [id]);

  async function save(input: MedInput) {
    setSaving(true);
    const err = await updateMedication(id, input);
    if (err) {
      setSaving(false);
      Alert.alert('Not saved', err);
      return;
    }
    const warning = await applyReminders(input.reminders && !input.as_needed);
    setSaving(false);
    if (warning) Alert.alert('Medicine saved', warning);
    router.back();
  }

  return (
    <Screen>
      <ScreenHeader title="Edit medicine" />
      {error ? (
        <AppText variant="body">{error}</AppText>
      ) : med ? (
        <MedForm initial={med} submitLabel="Save changes" saving={saving} onSubmit={save} />
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
    </Screen>
  );
}
