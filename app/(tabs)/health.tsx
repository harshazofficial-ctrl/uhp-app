// My Health — the personal medical record library: search, filter by type,
// and a chronological list grouped by month. Plus medical history.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { EmptyState } from '../../src/components/EmptyState';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { Section } from '../../src/components/Section';
import { colors, radius, space, type } from '../../src/design/tokens';
import { DocumentRow } from '../../src/features/records/DocumentRow';
import { CATEGORIES, categoryLabel, DocCategory, HealthDocument } from '../../src/features/records/types';
import { useDocuments } from '../../src/features/records/useDocuments';

function monthKey(doc: HealthDocument): string {
  const d = doc.doc_date ?? doc.created_at.slice(0, 10);
  const [y, m] = d.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function MyHealth() {
  const { documents, loading, error, reload } = useDocuments();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<DocCategory | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (category && d.category !== category) return false;
      if (!q) return true;
      return [d.title, d.provider_name, d.doctor_name, d.department, d.notes, categoryLabel(d.category)]
        .filter(Boolean)
        .some((field) => (field as string).toLowerCase().includes(q));
    });
  }, [documents, query, category]);

  const groups = useMemo(() => {
    const map = new Map<string, HealthDocument[]>();
    for (const d of filtered) {
      const k = monthKey(d);
      map.set(k, [...(map.get(k) ?? []), d]);
    }
    return [...map.entries()];
  }, [filtered]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of documents) c[d.category] = (c[d.category] ?? 0) + 1;
    return c;
  }, [documents]);

  return (
    <Screen bottomInset={120}>
      <View style={{ gap: space.xs }}>
        <AppText variant="title" accessibilityRole="header">My Health</AppText>
        <AppText variant="body" color={colors.inkMuted}>
          {documents.length ? `${documents.length} record${documents.length === 1 ? '' : 's'}, newest first.` : 'All your medical records in one place.'}
        </AppText>
      </View>

      {documents.length > 0 ? (
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search name, doctor, hospital…"
            placeholderTextColor={colors.inkMuted}
            style={styles.searchInput}
            accessibilityLabel="Search records"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      ) : null}

      {documents.length > 0 ? (
        <ChipGroup
          options={CATEGORIES.filter((c) => counts[c.value]).map((c) => ({ value: c.value, label: `${c.label} (${counts[c.value]})` }))}
          value={category}
          onChange={setCategory}
        />
      ) : null}

      {documents.some((d) => d.status === 'needs_review') ? (
        <Card tone="accent" onPress={() => router.push('/records/queue')} accessibilityLabel="Scans waiting for your check" style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">
            {documents.filter((d) => d.status === 'needs_review').length} scan(s) waiting for your check
          </AppText>
          <AppText variant="small">Tap to review what UHP read and confirm it.</AppText>
        </Card>
      ) : null}

      {loading ? <ActivityIndicator color={colors.accent} /> : null}

      {error ? (
        <Card tone="info" style={{ gap: space.sm }}>
          <AppText variant="body">{error}</AppText>
          <Button title="Try again" variant="secondary" onPress={reload} />
        </Card>
      ) : null}

      {!loading && !error && documents.length === 0 ? (
        <Card tone="info" style={{ gap: space.md }}>
          <AppText variant="bodyStrong">Start your health record</AppText>
          <AppText variant="small">
            Add a prescription or lab report from your camera, photos or Files. It is stored privately — only you can open it.
          </AppText>
          <Button title="Add a document" icon="cloud-upload-outline" onPress={() => router.push('/upload')} />
          <Button title="Find documents in my photos" variant="ghost" icon="sparkles-outline" onPress={() => router.push('/import/gallery')} />
        </Card>
      ) : null}

      {!loading && documents.length > 0 && filtered.length === 0 ? (
        <EmptyState icon="search-outline" title="No matching records" body="Try a different word or clear the filter." />
      ) : null}

      {groups.map(([month, docs]) => (
        <Section key={month} title={month} grouped>
          {docs.map((d) => (
            <DocumentRow key={d.id} doc={d} />
          ))}
        </Section>
      ))}

      <Section title="Your health profile" grouped>
        <ListRow icon="clipboard-outline" title="Medical history" subtitle="Conditions, surgeries, allergies" onPress={() => router.push('/account/history')} />
        <ListRow icon="medical-outline" title="Emergency card" onPress={() => router.push('/account/emergency')} />
        <ListRow icon="git-commit-outline" title="Health timeline" subtitle="Your history, from first record to today" onPress={() => router.push('/timeline')} />
        <ListRow icon="location-outline" title="Find care nearby" subtitle="Hospitals, specialists, pharmacies, labs" onPress={() => router.push('/nearby')} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.button,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, ...type.body, color: colors.ink, paddingVertical: space.sm },
});
