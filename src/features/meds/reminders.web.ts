// Web version of reminders.ts — phone notifications don't exist in the browser
// demo, so every function here is a safe no-op with the same shape.

import { Medication } from './types';

export type ReminderPermission = 'granted' | 'denied' | 'undetermined';
export type SyncResult = { scheduled: number; skipped: number; permission: ReminderPermission };
export const WATER_TIMES = [9, 11, 13, 15, 17, 19, 21];

let privateReminders = false;
let waterReminders = false;

export async function reminderPermission(): Promise<ReminderPermission> {
  return 'denied';
}
export async function askReminderPermission(): Promise<ReminderPermission> {
  return 'denied';
}
export function openPhoneSettings() {}
export async function getPrivateReminders(): Promise<boolean> {
  return privateReminders;
}
export async function setPrivateReminders(value: boolean) {
  privateReminders = value;
}
export async function cancelAllReminders() {}
export async function getWaterReminders(): Promise<boolean> {
  return waterReminders;
}
export async function setWaterReminders(on: boolean): Promise<ReminderPermission> {
  waterReminders = false;
  return on ? 'denied' : 'undetermined';
}
export async function syncReminders(_meds: Medication[]): Promise<SyncResult> {
  return { scheduled: 0, skipped: 0, permission: 'denied' };
}
export function onReminderTapped(_handler: (kind: 'med' | 'water') => void): () => void {
  return () => {};
}
export async function scheduledCount(): Promise<number> {
  return 0;
}
export async function sendTestReminder(): Promise<ReminderPermission> {
  return 'denied';
}
