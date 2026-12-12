// Medication reminders — LOCAL notifications scheduled on the phone itself.
// They fire even with no internet. Nothing is sent to any server.
//
// How it works: every time the medicine list changes (and when the app
// opens), we cancel all UHP reminders and schedule them again from the
// current list. iPhone allows 64 pending reminders per app, so:
//   * ongoing medicines use ONE repeating reminder per time (per weekday)
//   * medicines with an end date (or a future start date) use one-off
//     reminders for the next 7 days; opening the app tops them up.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import { addDays, isScheduledOn, localISO, medTitle } from './schedule';
import { Medication } from './types';

const PREFIX = 'uhp-med:';
const MAX_REMINDERS = 52; // iPhone allows 64; leave room for 7 water reminders + tests
const PRIVATE_KEY = 'uhp.reminders.private';
const ONE_OFF_DAYS = 7;

// Show reminders as a banner even when UHP is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export type ReminderPermission = 'granted' | 'denied' | 'undetermined';

export async function reminderPermission(): Promise<ReminderPermission> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

// Ask once; if the user said no before, iPhone won't ask again — we then
// offer to open Settings instead.
export async function askReminderPermission(): Promise<ReminderPermission> {
  const current = await reminderPermission();
  if (current !== 'undetermined') return current;
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return p.granted ? 'granted' : 'denied';
}

export function openPhoneSettings() {
  Linking.openSettings();
}

// "Hide medicine names on the lock screen"
export async function getPrivateReminders(): Promise<boolean> {
  return (await AsyncStorage.getItem(PRIVATE_KEY)) === '1';
}

export async function setPrivateReminders(value: boolean) {
  await AsyncStorage.setItem(PRIVATE_KEY, value ? '1' : '0');
}

async function cancelWithPrefix(prefix: string) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter((n) => n.identifier.startsWith(prefix)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

// Medicine reminders only (rescheduled whenever the medicine list changes).
async function cancelMedReminders() {
  await cancelWithPrefix(PREFIX);
}

// Everything UHP has scheduled — used on sign-out.
export async function cancelAllReminders() {
  await cancelWithPrefix('uhp-');
  await AsyncStorage.removeItem(WATER_KEY);
}

// ---------------------------------------------------------------------
// Water reminders: every 2 hours from 9:00 to 21:00 (7 a day)
// ---------------------------------------------------------------------
const WATER_PREFIX = 'uhp-water:';
const WATER_KEY = 'uhp.reminders.water';
export const WATER_TIMES = [9, 11, 13, 15, 17, 19, 21];

export async function getWaterReminders(): Promise<boolean> {
  return (await AsyncStorage.getItem(WATER_KEY)) === '1';
}

export async function setWaterReminders(on: boolean): Promise<ReminderPermission> {
  await cancelWithPrefix(WATER_PREFIX);
  if (!on) {
    await AsyncStorage.setItem(WATER_KEY, '0');
    return reminderPermission();
  }
  const permission = await askReminderPermission();
  if (permission !== 'granted') {
    await AsyncStorage.setItem(WATER_KEY, '0');
    return permission;
  }
  for (const hour of WATER_TIMES) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${WATER_PREFIX}${hour}`,
      content: { title: 'Time for some water', body: 'Tap to log a glass in UHP.', sound: true, data: { kind: 'water' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 },
    });
  }
  await AsyncStorage.setItem(WATER_KEY, '1');
  return permission;
}

function content(med: Medication, time: string, hidden: boolean): Notifications.NotificationContentInput {
  return {
    title: 'Time for your medicine',
    body: hidden ? 'Open UHP to see which medicine is due.' : [medTitle(med), med.dose].filter(Boolean).join(' — '),
    sound: true,
    data: { kind: 'med', medId: med.id, time },
  };
}

export type SyncResult = { scheduled: number; skipped: number; permission: ReminderPermission };

export async function syncReminders(meds: Medication[]): Promise<SyncResult> {
  const permission = await reminderPermission();
  await cancelMedReminders();
  if (permission !== 'granted') return { scheduled: 0, skipped: 0, permission };

  const hidden = await getPrivateReminders();
  const today = localISO();
  const now = new Date();
  const wanted = meds.filter((m) => m.status === 'active' && m.reminders && !m.as_needed && m.times.length);

  type Job = { id: string; med: Medication; time: string; trigger: Notifications.NotificationTriggerInput; when: number };
  const repeating: Job[] = [];
  const oneOff: Job[] = [];

  for (const med of wanted) {
    if (med.end_date && med.end_date < today) continue; // finished
    const ongoing = !med.end_date && med.start_date <= today;

    for (const time of med.times) {
      const [hour, minute] = time.split(':').map(Number);
      if (ongoing) {
        const days = med.days && med.days.length < 7 ? med.days : null;
        if (!days) {
          repeating.push({
            id: `${PREFIX}${med.id}:${time}`,
            med,
            time,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
            when: 0,
          });
        } else {
          for (const weekday of days) {
            repeating.push({
              id: `${PREFIX}${med.id}:${time}:w${weekday}`,
              med,
              time,
              trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute },
              when: 0,
            });
          }
        }
      } else {
        for (let i = 0; i < ONE_OFF_DAYS; i++) {
          const iso = addDays(today, i);
          if (!isScheduledOn(med, iso)) continue;
          const [y, mo, d] = iso.split('-').map(Number);
          const date = new Date(y, mo - 1, d, hour, minute);
          if (date <= now) continue;
          oneOff.push({
            id: `${PREFIX}${med.id}:${time}:${iso}`,
            med,
            time,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
            when: date.getTime(),
          });
        }
      }
    }
  }

  // Repeating reminders first (they cover every day), then the soonest one-offs.
  const jobs = [...repeating, ...oneOff.sort((a, b) => a.when - b.when)];
  const toSchedule = jobs.slice(0, MAX_REMINDERS);
  for (const job of toSchedule) {
    await Notifications.scheduleNotificationAsync({
      identifier: job.id,
      content: content(job.med, job.time, hidden),
      trigger: job.trigger,
    });
  }
  return { scheduled: toSchedule.length, skipped: jobs.length - toSchedule.length, permission };
}

// Listen for the user tapping a reminder. Returns a function to stop listening.
export function onReminderTapped(handler: (kind: 'med' | 'water') => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { kind?: string } | undefined;
    if (data?.kind === 'med' || data?.kind === 'water') handler(data.kind);
  });
  return () => sub.remove();
}

// How many UHP reminders are waiting on this phone.
export async function scheduledCount(): Promise<number> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all.filter((n) => n.identifier.startsWith(PREFIX)).length;
}

// A one-off reminder in 10 seconds, to check notifications work on this phone.
export async function sendTestReminder(): Promise<ReminderPermission> {
  const permission = await askReminderPermission();
  if (permission !== 'granted') return permission;
  await Notifications.scheduleNotificationAsync({
    identifier: `uhp-test:${Date.now()}`,
    content: { title: 'UHP test reminder', body: 'Medicine reminders are working on this phone.', sound: true, data: { kind: 'med' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 10 },
  });
  return permission;
}
