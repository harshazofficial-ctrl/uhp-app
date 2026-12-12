// Medicine details — schedule, last 7 days, dose history, and
// Edit / Pause / Stop / Delete.

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { colors, radius, space } from '../../src/design/tokens';
import { deleteMedication, getMedication, logsForMedication, updateMedication } from '../../src/features/meds/api';
import {
  addDays,
  dateRangeSummary,
  formatTime,
  isScheduledOn,
  localISO,
  medTitle,
  scheduleSummary,
} from '../../src/features/meds/schedule';
import { DoseLog, FORM_OPTIONS, Medication, MedStatus } from '../../src/features/meds/types';
import { refreshReminders } from '../../src/features/meds/useMeds';

function shortDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function MedicineDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [med, setMed] = useState<Medication | null>(null);
  const [logs, setLogs] = useState<DoseLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await getMedication(id);
    if (r.error !== null) {
      setError(r.error);
      return;
    }
    setMed(r.data);
    setLogs(await logsForMedication(id));
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function setStatus(status: MedStatus) {
    setBusy(true);
    const err = await updateMedication(id, { status });
    if (!err) await refreshReminders();
    setBusy(false);
    if (err) Alert.alert('Not saved', err);
    else load();
  }

  function confirmStop() {
    Alert.alert('Stop this medicine?', 'Reminders stop. Your dose history is kept. You can start it again later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop', onPress: () => setStatus('stopped') },
    ]);
  }

  function confirmDelete() {
    Alert.alert(
      'Delete this medicine?',
      'The medicine, its reminders and its whole dose history will be permanently deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            const err = await deleteMedication(id);
            if (!err) await refreshReminders();
            setBusy(false);
            if (err) Alert.alert('Not deleted', err);
            else router.back();
          },
        },
      ],
    );
  }

  if (error) {
    return (
      <Screen>
        <ScreenHeader title="Medicine" />
        <AppText variant="body">{error}</AppText>
      </Screen>
    );
  }
  if (!med) {
    return (
      <Screen>
        <ScreenHeader title="Medicine" />
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  // Last 7 days, only counting doses that were scheduled (no guessing).
  const today = localISO();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  let due = 0;
  let taken = 0;
  let skipped = 0;
  for (const day of week) {
    if (!isScheduledOn({ ...med, status: 'active' }, day)) continue;
    for (const t of med.times) {
      due += 1;
      const log = logs.find((l) => l.dose_date === day && l.dose_time === t);
      if (log?.status === 'taken') taken += 1;
      if (log?.status === 'skipped') skipped += 1;
    }
  }
  const formLabel = FORM_OPTIONS.find((f) => f.value === med.form)?.label;

  return (
    <Screen>
      <ScreenHeader title={medTitle(med)} subtitle={[formLabel, med.dose].filter(Boolean).join(' · ') || undefined} />

      {med.status !== 'active' ? (
        <Card tone="info" style={{ gap: space.md }}>
          <AppText variant="bodyStrong">{med.status === 'paused' ? 'Paused' : 'Stopped'}</AppText>
          <AppText variant="small">No reminders while {med.status === 'paused' ? 'paused' : 'stopped'}.</AppText>
          <Button title={med.status === 'paused' ? 'Resume' : 'Start again'} icon="play-outline" onPress={() => setStatus('active')} loading={busy} />
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <Row icon="time-outline" label="Schedule" value={scheduleSummary(med)} />
        <Row icon="calendar-outline" label="Dates" value={dateRangeSummary(med)} />
        <Row
          icon="notifications-outline"
          label="Reminders"
          value={med.as_needed ? 'None (only when needed)' : med.reminders ? 'On' : 'Off'}
        />
        {med.instructions ? <Row icon="information-circle-outline" label="Instructions" value={med.instructions} /> : null}
        {med.document_id ? (
          <Button title="View prescription" variant="ghost" icon="document-text-outline" onPress={() => router.push(`/records/${med.document_id}`)} />
        ) : null}
      </Card>

      {!med.as_needed ? (
        <Card style={{ gap: space.sm }}>
          <AppText variant="heading">Last 7 days</AppText>
          {due ? (
            <AppText variant="body">
              {taken} taken · {skipped} skipped · {due - taken - skipped} not marked (of {due} doses)
            </AppText>
          ) : (
            <AppText variant="small" color={colors.inkMuted}>No doses were scheduled in the last 7 days.</AppText>
          )}
        </Card>
      ) : null}

      <Card style={{ gap: space.sm }}>
        <AppText variant="heading">History</AppText>
        {logs.length ? (
          logs.slice(0, 30).map((l) => (
            <View key={l.id} style={styles.logRow}>
              <Ionicons
                name={l.status === 'taken' ? 'checkmark-circle' : 'remove-circle-outline'}
                size={18}
                color={l.status === 'taken' ? colors.success : colors.inkMuted}
              />
              <AppText variant="small" style={{ flex: 1 }}>
                {shortDate(l.dose_date)}
                {l.dose_time.startsWith('as-needed-') ? '' : ` · ${formatTime(l.dose_time)} dose`}
              </AppText>
              <AppText variant="small" color={l.status === 'taken' ? colors.success : colors.inkMuted}>
                {l.status === 'taken'
                  ? `Taken ${new Date(l.logged_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
                  : 'Skipped'}
              </AppText>
            </View>
          ))
        ) : (
          <AppText variant="small" color={colors.inkMuted}>No doses marked yet.</AppText>
        )}
      </Card>

      <View style={{ gap: space.sm }}>
        <Button title="Edit" variant="secondary" icon="create-outline" onPress={() => router.push(`/meds/edit/${med.id}`)} />
        {med.status === 'active' ? (
          <>
            <Button title="Pause" variant="ghost" icon="pause-outline" onPress={() => setStatus('paused')} disabled={busy} />
            <Button title="Stop taking" variant="ghost" icon="stop-circle-outline" onPress={confirmStop} disabled={busy} />
          </>
        ) : null}
        <Button title="Delete medicine" variant="ghost" icon="trash-outline" onPress={confirmDelete} disabled={busy} />
      </View>
    </Screen>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.accent} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color={colors.inkMuted}>{label}</AppText>
        <AppText variant="body">{value}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderRadius: radius.button,
  },
});
