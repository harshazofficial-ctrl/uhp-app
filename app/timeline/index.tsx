// Health timeline — everything in UHP in date order, newest first, grouped
// by month, with filters. Future appointments show under "Coming up".

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { EmptyState } from '../../src/components/EmptyState';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, space } from '../../src/design/tokens';
import { localISO } from '../../src/features/meds/schedule';
import { deleteEvent, loadTimeline, TimelineCategory, TimelineItem } from '../../src/features/timeline/api';

const FILTERS: { value: TimelineCategory; label: string }[] = [
  { value: 'records', label: 'Records' },
  { value: 'medicines', label: 'Medicines' },
  { value: 'measurements', label: 'Measurements' },
  { value: 'history', label: 'History and events' },
];

const PAGE = 80;

function dayLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function monthLabel(iso: string) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function Timeline() {
  const [items, setItems] = useState<TimelineItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TimelineCategory | null>(null);
  const [shown, setShown] = useState(PAGE);

  const load = useCallback(async () => {
    const r = await loadTimeline();
    if (r.error !== null) setError(r.error);
    else {
      setError(null);
      setItems(r.data);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function open(item: TimelineItem) {
    if (item.route) {
      router.push(item.route as never);
      return;
    }
    const e = item.event;
    if (!e) return;
    Alert.alert(e.title, [item.subtitle, dayLabel(e.occurred_on), e.details].filter(Boolean).join('\n'), [
      { text: 'Edit', onPress: () => router.push(`/timeline/new?id=${e.id}`) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteEvent(e.id);
          if (err) Alert.alert('Not deleted', err);
          else load();
        },
      },
      { text: 'Close', style: 'cancel' },
    ]);
  }

  const today = localISO();
  const filtered = (items ?? []).filter((i) => !filter || i.category === filter);
  const upcoming = filtered.filter((i) => i.date > today).reverse(); // soonest first
  const past = filtered.filter((i) => i.date <= today);
  const visible = past.slice(0, shown);

  // Group past items by month
  const groups: { month: string; items: TimelineItem[] }[] = [];
  for (const it of visible) {
    const key = it.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === key) last.items.push(it);
    else groups.push({ month: key, items: [it] });
  }

  return (
    <Screen>
      <ScreenHeader title="Health timeline" subtitle="Your records, medicines, readings and health events in one place." />
      <Button title="Add an event" icon="add-circle-outline" variant="secondary" onPress={() => router.push('/timeline/new')} />
      <ChipGroup options={FILTERS} value={filter} onChange={(v) => { setFilter(v); setShown(PAGE); }} />

      {error ? (
        <Card style={{ gap: space.md }}>
          <AppText variant="body">{error}</AppText>
          <Button title="Try again" variant="secondary" onPress={load} />
        </Card>
      ) : !items ? (
        <ActivityIndicator color={colors.accent} />
      ) : !filtered.length ? (
        <EmptyState
          icon="git-commit-outline"
          title="Nothing here yet"
          body="Upload a record, add a medicine, log a reading or add an event, and it will appear on your timeline."
        />
      ) : (
        <>
          {upcoming.length ? (
            <View style={{ gap: space.sm }}>
              <AppText variant="heading">Coming up</AppText>
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {upcoming.map((it, i) => (
                  <Row key={it.key} item={it} first={i === 0} onPress={() => open(it)} />
                ))}
              </Card>
            </View>
          ) : null}

          {groups.map((g) => (
            <View key={g.month} style={{ gap: space.sm }}>
              <AppText variant="heading">{monthLabel(`${g.month}-01`)}</AppText>
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {g.items.map((it, i) => (
                  <Row key={it.key} item={it} first={i === 0} onPress={() => open(it)} />
                ))}
              </Card>
            </View>
          ))}

          {past.length > shown ? (
            <Button title="Show older" variant="ghost" icon="chevron-down" onPress={() => setShown((n) => n + PAGE)} />
          ) : past.length ? (
            <AppText variant="caption" color={colors.inkMuted} align="center">
              That's the start of your timeline.
            </AppText>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function Row({ item, first, onPress }: { item: TimelineItem; first: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.row, !first && styles.divider]} accessibilityRole="button">
      <View style={styles.date}>
        <AppText variant="caption" color={colors.inkMuted}>{dayLabel(item.date)}</AppText>
      </View>
      <Ionicons name={item.icon} size={20} color={colors.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">{item.title}</AppText>
        {item.subtitle ? <AppText variant="small" color={colors.inkMuted}>{item.subtitle}</AppText> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  date: { width: 52 },
});
