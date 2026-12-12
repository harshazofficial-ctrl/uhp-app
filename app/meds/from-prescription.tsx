// Add from my prescriptions — medicines you already checked on the AI
// review screen, grouped by prescription. Tap one to add it (pre-filled).

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { EmptyState } from '../../src/components/EmptyState';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { colors } from '../../src/design/tokens';
import { PrescriptionChoice, prescriptionChoices } from '../../src/features/meds/api';
import { formatDate } from '../../src/lib/dates';

export default function FromPrescription() {
  const [items, setItems] = useState<PrescriptionChoice[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      prescriptionChoices().then((r) => (r.error !== null ? setError(r.error) : setItems(r.data)));
    }, []),
  );

  const groups = new Map<string, PrescriptionChoice[]>();
  for (const it of items ?? []) groups.set(it.document_id, [...(groups.get(it.document_id) ?? []), it]);

  return (
    <Screen>
      <ScreenHeader title="Add from prescriptions" subtitle="Medicines you checked after reading a prescription with AI." />
      {error ? (
        <AppText variant="body">{error}</AppText>
      ) : !items ? (
        <ActivityIndicator color={colors.accent} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title="Nothing to add"
          body='All medicines from your checked prescriptions are already in your list. Use "Read with AI" on a prescription to add more.'
        />
      ) : (
        [...groups.values()].map((list) => (
          <Section
            key={list[0].document_id}
            title={`${list[0].document_title}${list[0].document_date ? ` · ${formatDate(list[0].document_date)}` : ''}`}
            grouped
          >
            {list.map((it) => (
              <ListRow
                key={it.id}
                icon="add-circle-outline"
                title={it.strength ? `${it.name} ${it.strength}` : it.name}
                subtitle={[it.dosage, it.frequency, it.duration].filter(Boolean).join(' · ') || 'No dose details'}
                onPress={() => router.push(`/meds/new?itemId=${it.id}`)}
              />
            ))}
          </Section>
        ))
      )}
    </Screen>
  );
}
