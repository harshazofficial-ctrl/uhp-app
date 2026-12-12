// Review queue — every document the AI has read that is waiting for the
// user's check. Tap one to review and confirm (or discard).

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { EmptyState } from '../../src/components/EmptyState';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { colors, radius, space } from '../../src/design/tokens';
import { supabase } from '../../src/lib/supabase';

type Row = { id: string; created_at: string; result: { title?: string; document_type?: string; confidence?: string }; document_id: string };

const TYPE_LABEL: Record<string, string> = {
  prescription: 'Prescription',
  lab_report: 'Lab report',
  imaging: 'Imaging',
  consultation: 'Consultation',
  other: 'Other',
  unreadable: 'Could not read',
};

export default function ReviewQueue() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      supabase
        .from('ai_extractions')
        .select('id, created_at, result, document_id')
        .eq('status', 'needs_review')
        .order('created_at', { ascending: false })
        .then(({ data }) => setRows((data ?? []) as Row[]));
    }, []),
  );

  return (
    <Screen>
      <ScreenHeader title="Waiting for your check" subtitle="Review each one. Nothing is saved until you confirm it." />
      {rows === null ? <ActivityIndicator color={colors.accent} /> : null}
      {rows && !rows.length ? (
        <EmptyState icon="checkmark-done-outline" title="All caught up" body="There are no scans waiting for review." />
      ) : null}
      {rows && rows.length ? (
        <Section grouped>
          {rows.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/records/review/${r.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`Review ${r.result?.title ?? 'document'}`}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
            >
              <View style={styles.icon}>
                <Ionicons name="sparkles-outline" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>{r.result?.title ?? 'Medical document'}</AppText>
                <AppText variant="small" color={r.result?.confidence === 'low' ? colors.warning : colors.inkMuted}>
                  {TYPE_LABEL[r.result?.document_type ?? 'other'] ?? 'Other'}
                  {r.result?.confidence === 'low' ? ' · hard to read' : ''}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
            </Pressable>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  icon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
