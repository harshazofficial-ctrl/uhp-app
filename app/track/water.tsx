// Water — today's progress, one-tap and custom amounts, today's entries
// (tap to remove), daily goal, optional reminders, and a link to the chart.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ChipGroup } from '../../src/components/ChipGroup';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { TextField } from '../../src/components/TextField';
import { ToggleRow } from '../../src/components/ToggleRow';
import { colors, radius, space } from '../../src/design/tokens';
import { getWaterReminders, openPhoneSettings, setWaterReminders } from '../../src/features/meds/reminders';
import { addMeasurement, deleteMeasurement, waterToday } from '../../src/features/track/api';
import { Measurement } from '../../src/features/track/metrics';
import { WaterCard } from '../../src/features/track/WaterCard';
import { useProfile } from '../../src/lib/profile';

const GOALS = ['1500', '2000', '2500', '3000', '3500'].map((v) => ({ value: v, label: `${Number(v) / 1000} L` }));

export default function Water() {
  const { profile, saveProfile } = useProfile();
  const [entries, setEntries] = useState<Measurement[]>([]);
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [reminders, setReminders] = useState(false);
  const goal = profile?.water_goal_ml ?? 2000;

  const load = useCallback(async () => {
    const r = await waterToday();
    if (r.error === null) setEntries(r.data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      getWaterReminders().then(setReminders);
    }, [load]),
  );

  const total = entries.reduce((a, e) => a + e.value, 0);

  async function add(ml: number): Promise<string | null> {
    const r = await addMeasurement({ metric: 'water', value: ml, unit: 'ml' });
    if (r.error !== null) return r.error;
    setEntries((prev) => [r.data, ...prev]);
    return null;
  }

  async function addCustom() {
    const ml = Math.round(Number(custom.trim()));
    if (!isFinite(ml) || ml < 10 || ml > 5000) {
      setCustomError('Enter between 10 and 5000 ml.');
      return;
    }
    setCustomError(null);
    const err = await add(ml);
    if (err) Alert.alert('Not saved', err);
    else setCustom('');
  }

  function openEntry(m: Measurement) {
    const at = new Date(m.measured_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    Alert.alert(`${Math.round(m.value)} ml`, at, [
      { text: 'Edit', onPress: () => router.push(`/track/log?id=${m.id}`) },
      { text: 'Remove', style: 'destructive', onPress: () => remove(m) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function remove(m: Measurement) {
    Alert.alert('Remove this entry?', `${Math.round(m.value)} ml at ${new Date(m.measured_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteMeasurement(m.id);
          if (err) Alert.alert('Not removed', err);
          else setEntries((prev) => prev.filter((x) => x.id !== m.id));
        },
      },
    ]);
  }

  async function changeGoal(v: string | null) {
    if (!v) return;
    const err = await saveProfile({ water_goal_ml: Number(v) });
    if (err) Alert.alert('Not saved', err);
  }

  async function toggleReminders(on: boolean) {
    setReminders(on);
    const p = await setWaterReminders(on);
    if (on && p !== 'granted') {
      setReminders(false);
      Alert.alert('Notifications are off', 'Turn on notifications for this app in iPhone Settings to get water reminders.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: openPhoneSettings },
      ]);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Water" subtitle="Tap to log a glass. Your goal resets each day." />

      <WaterCard totalMl={total} goalMl={goal} onAdd={add} showDetails={false} />

      <View style={styles.customRow}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Other amount (ml)"
            value={custom}
            onChangeText={setCustom}
            placeholder="e.g. 330"
            keyboardType="number-pad"
            maxLength={4}
            error={customError ?? undefined}
            onSubmitEditing={addCustom}
          />
        </View>
        <View style={{ paddingTop: 22 }}>
          <Button title="Add" variant="secondary" onPress={addCustom} />
        </View>
      </View>

      <Section title="Today">
        {entries.length ? <AppText variant="caption" color={colors.inkMuted}>Tap an entry to change or remove it.</AppText> : null}
        {entries.length ? (
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {entries.map((m, i) => (
              <Pressable
                key={m.id}
                onPress={() => openEntry(m)}
                style={[styles.entry, i > 0 && styles.divider]}
                accessibilityRole="button"
                accessibilityHint="Opens edit and remove options"
              >
                <Ionicons name="water" size={18} color={colors.accent} />
                <AppText variant="body" style={{ flex: 1 }}>{Math.round(m.value)} ml</AppText>
                <AppText variant="small" color={colors.inkMuted}>
                  {new Date(m.measured_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                </AppText>
              </Pressable>
            ))}
          </Card>
        ) : (
          <AppText variant="small" color={colors.inkMuted}>Nothing logged yet today.</AppText>
        )}
      </Section>

      <Section title="Daily goal">
        <ChipGroup allowClear={false} options={GOALS} value={GOALS.some((g) => Number(g.value) === goal) ? String(goal) : null} onChange={changeGoal} />
        <AppText variant="caption" color={colors.inkMuted}>
          How much you need depends on your body, the weather and activity. If your doctor has given you a fluid limit,
          follow that instead.
        </AppText>
      </Section>

      <Section title="Reminders">
        <View style={styles.group}>
          <ToggleRow
            title="Remind me to drink water"
            description="Every 2 hours from 9 am to 9 pm, on this phone."
            value={reminders}
            onChange={toggleReminders}
          />
        </View>
      </Section>

      <Button title="See water history" variant="ghost" icon="bar-chart-outline" onPress={() => router.push('/track/history/water')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  customRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
