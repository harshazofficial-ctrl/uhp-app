// Medicines — today's doses (Taken / Skip), "only when needed" medicines,
// the medicine list, and reminder settings.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { EmptyState } from '../../src/components/EmptyState';
import { ListRow } from '../../src/components/ListRow';
import { Screen } from '../../src/components/Screen';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { Section } from '../../src/components/Section';
import { ToggleRow } from '../../src/components/ToggleRow';
import { colors, radius, space } from '../../src/design/tokens';
import { prescriptionChoices, setDoseStatus } from '../../src/features/meds/api';
import { DoseRow } from '../../src/features/meds/DoseRow';
import {
  askReminderPermission,
  getPrivateReminders,
  openPhoneSettings,
  reminderPermission,
  ReminderPermission,
  scheduledCount,
  sendTestReminder,
  setPrivateReminders,
} from '../../src/features/meds/reminders';
import { dateRangeSummary, isLate, medTitle, scheduleSummary } from '../../src/features/meds/schedule';
import { DoseStatus } from '../../src/features/meds/types';
import { refreshReminders, useMeds } from '../../src/features/meds/useMeds';

export default function Medicines() {
  const { meds, active, asNeeded, asNeededLogs, doses, today, loading, error, reload, markDose } = useMeds();
  const [permission, setPermission] = useState<ReminderPermission>('granted');
  const [hideNames, setHideNames] = useState(false);
  const [fromRx, setFromRx] = useState(0);
  const [pending, setPending] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      reminderPermission().then(setPermission);
      getPrivateReminders().then(setHideNames);
      prescriptionChoices().then((r) => setFromRx(r.data?.length ?? 0));
      scheduledCount().then(setPending).catch(() => setPending(null));
    }, []),
  );

  async function mark(medId: string, time: string, status: DoseStatus | null) {
    const err = await markDose(medId, time, status);
    if (err) Alert.alert('Not saved', err);
  }

  async function noteAsNeeded(medId: string, name: string) {
    const err = await setDoseStatus(medId, today, `as-needed-${Date.now()}`, 'taken');
    if (err) Alert.alert('Not saved', err);
    else {
      Alert.alert('Noted', `${name} taken at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`);
      reload();
    }
  }

  async function turnOnReminders() {
    const p = await askReminderPermission();
    setPermission(p);
    if (p === 'granted') {
      const r = await refreshReminders();
      Alert.alert('Reminders on', r ? `${r.scheduled} reminder${r.scheduled === 1 ? '' : 's'} set on this phone.` : 'Reminders are set.');
    } else {
      openPhoneSettings();
    }
  }

  async function testReminder() {
    const p = await sendTestReminder();
    setPermission(p);
    if (p === 'granted') {
      Alert.alert('Test reminder set', 'It will arrive in about 10 seconds. You can lock your phone to see it on the lock screen.');
    } else {
      Alert.alert('Notifications are off', 'Turn on notifications for this app in iPhone Settings to get reminders.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: openPhoneSettings },
      ]);
    }
  }

  async function toggleHideNames(value: boolean) {
    setHideNames(value);
    await setPrivateReminders(value);
    await refreshReminders();
  }

  const scheduled = doses.length;
  const taken = doses.filter((d) => d.log?.status === 'taken').length;
  const hasReminderMeds = active.some((m) => m.reminders && !m.as_needed);
  const paused = meds.filter((m) => m.status !== 'active');

  return (
    <Screen>
      <ScreenHeader title="Medicines" subtitle="Today's doses and your medicine list." />

      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : error ? (
        <Card style={{ gap: space.md }}>
          <AppText variant="body">{error}</AppText>
          <Button title="Try again" variant="secondary" onPress={reload} />
        </Card>
      ) : (
        <>
          {hasReminderMeds && permission !== 'granted' ? (
            <Card tone="info" style={{ gap: space.md }}>
              <AppText variant="bodyStrong">Reminders are off</AppText>
              <AppText variant="small">
                {permission === 'denied'
                  ? 'Notifications are turned off for this app in iPhone Settings, so you will not get medicine reminders.'
                  : 'Allow notifications so UHP can remind you when a dose is due.'}
              </AppText>
              <Button
                title={permission === 'denied' ? 'Open iPhone Settings' : 'Turn on reminders'}
                icon="notifications-outline"
                onPress={permission === 'denied' ? openPhoneSettings : turnOnReminders}
              />
            </Card>
          ) : null}

          <Section title={scheduled ? `Today · ${taken} of ${scheduled} taken` : 'Today'}>
            {scheduled ? (
              <View style={groupStyle}>
                {doses.map((d, i) => (
                  <View key={`${d.med.id}-${d.time}`} style={i > 0 ? dividerStyle : undefined}>
                    <DoseRow
                      dose={d}
                      late={isLate(d, today)}
                      onMark={(s) => mark(d.med.id, d.time, s)}
                      onOpen={() => router.push(`/meds/${d.med.id}`)}
                    />
                  </View>
                ))}
              </View>
            ) : (
              <EmptyState
                icon="medkit-outline"
                title={meds.length ? 'No doses due today' : 'No medicines yet'}
                body={meds.length ? 'Nothing is scheduled for today.' : 'Add a medicine to get reminders and keep a record of each dose.'}
              />
            )}
          </Section>

          {asNeeded.length ? (
            <Section title="Only when needed">
              <View style={groupStyle}>
                {asNeeded.map((m, i) => {
                  const count = asNeededLogs.filter((l) => l.medication_id === m.id).length;
                  return (
                    <View key={m.id} style={[{ padding: space.lg, gap: space.sm }, i > 0 ? dividerStyle : undefined]}>
                      <AppText variant="bodyStrong">{medTitle(m)}</AppText>
                      <AppText variant="small" color={colors.inkMuted}>
                        {count ? `Taken ${count} time${count === 1 ? '' : 's'} today` : 'Not taken today'}
                        {m.dose ? ` · ${m.dose}` : ''}
                      </AppText>
                      <Button title="I took a dose now" variant="secondary" icon="add" onPress={() => noteAsNeeded(m.id, m.name)} />
                    </View>
                  );
                })}
              </View>
            </Section>
          ) : null}

          <View style={{ gap: space.sm }}>
            <Button title="Add medicine" icon="add-circle-outline" onPress={() => router.push('/meds/new')} />
            {fromRx ? (
              <Button
                title={`Add from my prescriptions (${fromRx})`}
                variant="secondary"
                icon="document-text-outline"
                onPress={() => router.push('/meds/from-prescription')}
              />
            ) : null}
          </View>

          {active.length ? (
            <Section title="My medicines" grouped>
              {active.map((m) => (
                <ListRow
                  key={m.id}
                  icon={m.as_needed ? 'bandage-outline' : 'medical-outline'}
                  title={medTitle(m)}
                  subtitle={`${scheduleSummary(m)}\n${dateRangeSummary(m)}${m.reminders && !m.as_needed ? '' : ' · no reminders'}`}
                  onPress={() => router.push(`/meds/${m.id}`)}
                />
              ))}
            </Section>
          ) : null}

          {paused.length ? (
            <Section title="Paused or stopped" grouped>
              {paused.map((m) => (
                <ListRow
                  key={m.id}
                  icon="pause-circle-outline"
                  title={medTitle(m)}
                  subtitle={m.status === 'paused' ? 'Paused' : 'Stopped'}
                  onPress={() => router.push(`/meds/${m.id}`)}
                />
              ))}
            </Section>
          ) : null}

          <Section title="Reminders on this phone">
            <Card style={{ gap: space.md }}>
              <AppText variant="small" color={colors.inkMuted}>
                {permission !== 'granted'
                  ? 'Notifications are not allowed yet.'
                  : pending === null
                    ? 'Checking…'
                    : `${pending} reminder${pending === 1 ? '' : 's'} set. Times follow this phone's clock (${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} now).`}
              </AppText>
              <Button title="Send a test reminder" variant="secondary" icon="notifications-outline" onPress={testReminder} />
            </Card>
          </Section>

          {hasReminderMeds ? (
            <Section title="Reminder privacy">
              <View style={groupStyle}>
                <ToggleRow
                  title="Hide medicine names"
                  description='Reminders say "Time for your medicine" without the name, so others cannot see it on your lock screen.'
                  value={hideNames}
                  onChange={toggleHideNames}
                />
              </View>
              <AppText variant="caption" color={colors.inkMuted}>
                Reminders are stored only on this phone. If you use UHP on another phone, open the app there once to set them up.
              </AppText>
            </Section>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const groupStyle = {
  backgroundColor: colors.surface,
  borderRadius: radius.card,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden' as const,
};

const dividerStyle = { borderTopWidth: 1, borderTopColor: colors.border };
