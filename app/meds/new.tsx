// Add medicine. With ?itemId=<prescription item> the form is pre-filled
// from a confirmed prescription, and suggested times / end date are worked
// out from its wording — clearly marked for the user to check.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors } from '../../src/design/tokens';
import { createMedication, getPrescriptionItem } from '../../src/features/meds/api';
import { MedForm } from '../../src/features/meds/MedForm';
import { addDays, localISO, suggestDurationDays, suggestFromFrequency } from '../../src/features/meds/schedule';
import { MedInput } from '../../src/features/meds/types';
import { applyReminders } from '../../src/features/meds/useMeds';

export default function NewMedicine() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const [initial, setInitial] = useState<Partial<MedInput> | null>(itemId ? null : {});
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!itemId) return;
    getPrescriptionItem(itemId).then((item) => {
      if (!item) {
        setInitial({});
        return;
      }
      const freq = suggestFromFrequency(item.frequency);
      const days = suggestDurationDays(item.duration);
      const start = localISO();
      const written = [item.dosage, item.frequency, item.duration].filter(Boolean).join(' · ');
      setInitial({
        name: item.name,
        strength: item.strength,
        dose: item.dosage,
        instructions: item.instructions,
        as_needed: freq?.asNeeded ?? false,
        times: freq?.times.length ? freq.times : ['08:00'],
        start_date: start,
        end_date: days ? addDays(start, days - 1) : null,
        source_item_id: item.id,
        document_id: item.document_id,
      });
      setNote(
        `Filled in from your prescription${written ? ` ("${written}")` : ''}. ` +
          (freq ? 'The times and end date are suggestions — ' : 'We could not work out the times — ') +
          'please set them to match what your doctor told you.',
      );
    });
  }, [itemId]);

  async function save(input: MedInput) {
    setSaving(true);
    const result = await createMedication(input);
    if (result.error !== null) {
      setSaving(false);
      Alert.alert('Not saved', result.error);
      return;
    }
    const warning = await applyReminders(input.reminders && !input.as_needed);
    setSaving(false);
    if (warning) Alert.alert('Medicine saved', warning);
    router.replace('/meds');
  }

  return (
    <Screen>
      <ScreenHeader title="Add medicine" />
      {initial ? (
        <MedForm initial={initial} suggestedNote={note} submitLabel="Save medicine" saving={saving} onSubmit={save} />
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
    </Screen>
  );
}
