// useMeds — loads the medicine list and today's dose log, and reloads when
// the screen comes back into view. markDose() updates the screen at once
// (and puts it back if saving fails).

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { clearDose, listMedications, logsBetween, setDoseStatus } from './api';
import { askReminderPermission, syncReminders } from './reminders';
import { dosesForDate, localISO } from './schedule';
import { DoseLog, DoseStatus, Medication } from './types';

// Reload the medicine list from the server and reschedule reminders.
export async function refreshReminders() {
  const result = await listMedications();
  if (result.error === null) return syncReminders(result.data);
  return null;
}

export function useMeds() {
  const [meds, setMeds] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<DoseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState(localISO());

  const reload = useCallback(async () => {
    const day = localISO();
    setToday(day);
    const [m, l] = await Promise.all([listMedications(), logsBetween(day, day)]);
    if (m.error !== null) setError(m.error);
    else if (l.error !== null) setError(l.error);
    else {
      setError(null);
      setMeds(m.data);
      setLogs(l.data);
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const markDose = useCallback(
    async (medId: string, time: string, status: DoseStatus | null): Promise<string | null> => {
      const before = logs;
      const others = logs.filter((l) => !(l.medication_id === medId && l.dose_date === today && l.dose_time === time));
      setLogs(
        status
          ? [...others, { id: 'local', medication_id: medId, dose_date: today, dose_time: time, status, logged_at: new Date().toISOString() }]
          : others,
      );
      const err = status ? await setDoseStatus(medId, today, time, status) : await clearDose(medId, today, time);
      if (err) setLogs(before);
      return err;
    },
    [logs, today],
  );

  const doses = dosesForDate(meds, logs, today);
  const active = meds.filter((m) => m.status === 'active');
  const asNeeded = active.filter((m) => m.as_needed);
  const asNeededLogs = logs.filter((l) => l.dose_time.startsWith('as-needed-'));

  return { meds, active, asNeeded, asNeededLogs, doses, logs, today, loading, error, reload, markDose };
}

// After saving a medicine: ask for notification permission if reminders are
// wanted, then reschedule everything. Returns a message if reminders are off.
export async function applyReminders(wantReminders: boolean): Promise<string | null> {
  let message: string | null = null;
  if (wantReminders) {
    const permission = await askReminderPermission();
    if (permission === 'denied') {
      message = 'Notifications are turned off for this app, so reminders will not appear. You can turn them on in iPhone Settings.';
    }
  }
  await refreshReminders();
  return message;
}
