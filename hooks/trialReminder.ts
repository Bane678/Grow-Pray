import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { trialReminderAt, trialReminderText } from '../lib/trialReminder';

// The paywall promises "Day 12: we let you know before your trial ends". This
// keeps that promise: one local notification, two days before the store's own
// trial end date. It is set again from the store's answer every time the app
// opens, so it follows the real subscription: gone if they cancel, gone once
// the trial turns into a paid plan, back if notifications were rebuilt.
export const TRIAL_REMINDER_ID = 'trial-reminder';
export const TRIAL_REMINDER_TYPE = 'trial-reminder';
const NOTIFICATIONS_KEY = '@GrowPray:notificationsEnabled';

type Entitlement = { periodType?: string; willRenew?: boolean; expirationDate?: string | null } | undefined;

export async function syncTrialReminder(active: Entitlement): Promise<void> {
  try {
    const due = active && active.periodType === 'TRIAL' && active.willRenew && active.expirationDate
      ? trialReminderAt(active.expirationDate, Date.now())
      : null;
    await Notifications.cancelScheduledNotificationAsync(TRIAL_REMINDER_ID).catch(() => {});
    if (!due || !active?.expirationDate) return;
    // Never asks for permission here, and respects the in-app switch.
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    const stored = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    if (stored !== null && JSON.parse(stored) === false) return;
    const { title, body } = trialReminderText(active.expirationDate);
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_REMINDER_ID,
      content: { title, body, data: { type: TRIAL_REMINDER_TYPE } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: due },
    });
  } catch {
    // A missed reminder must never get in the way of the purchase itself.
  }
}
