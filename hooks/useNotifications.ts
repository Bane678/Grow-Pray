import { useState, useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';

import { type PrayerDeadlines, type ComputedDay } from './usePrayerTimes';
import { deadlineWarnings, scheduleDays, secondReminders, startAlerts } from '../lib/prayerCalc';
import { DEADLINE_WARNING_MINUTES, ISHA_LATER, PRAYER_MESSAGES, deadlineMessage } from '../lib/reminderWords';
import { readSecondReminders } from '../lib/onboarding';

const NOTIFICATIONS_KEY = '@GrowPray:notificationsEnabled';
const REFLECTION_REMINDER_KEY = '@GrowPray:reflectionReminder';
/** The prayers chosen in onboarding for a second reminder every day. */
const SECOND_REMINDERS_KEY = '@GrowPray:secondReminders';
const REFLECTION_REMINDER_ID = 'daily-reflection';
const REFLECTION_REMINDER_HOUR = 9; // 9:00 local

// Configure how notifications are handled when the app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

type PrayerTimings = {
  Fajr: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
  [key: string]: string;
};

const PRAYER_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// Local prayer icon assets - used as notification image attachments on iOS
const PRAYER_ICON_MODULES: Record<string, number> = {
  Fajr:    require('../assets/Garden Assets/Icons/Fajr.png'),
  Dhuhr:   require('../assets/Garden Assets/Icons/Dhuhr.png'),
  Asr:     require('../assets/Garden Assets/Icons/Asr.png'),
  Maghrib: require('../assets/Garden Assets/Icons/Maghrib.png'),
  Isha:    require('../assets/Garden Assets/Icons/Isha.png'),
};

async function getPrayerIconUri(prayer: string): Promise<string | null> {
  try {
    const mod = PRAYER_ICON_MODULES[prayer];
    if (mod == null) return null;
    const asset = Asset.fromModule(mod);
    await asset.downloadAsync();
    return asset.localUri ?? null;
  } catch {
    return null;
  }
}

// Fixed identifiers for decay notifications so we can cancel/replace them by ID
const DECAY_WARN_ID = 'garden-decay-warn';
const DECAY_CRITICAL_ID = 'garden-decay-critical';

// ─── Win-back ladder ─────────────────────────────────────────────────────────
//
// Prayer alerts only cover PRAYER_SCHEDULE_DAYS ahead, and the two decay alerts
// fire at 24h and 48h and then stop for good. Without this, a user who drifted
// away got nothing at all from roughly day 3 onward except the daily reflection
// reminder - the app went silent on exactly the people it most needed to reach.
//
// These are ordinary one-off dated notifications scheduled relative to *now*,
// and the whole ladder is cancelled and rebuilt every time the app opens. So
// "day 8" always means eight days after the user was last here, and the ladder
// resets itself the moment they come back. No server, no device tokens, and
// nothing about the user ever leaves the phone.
//
// Deliberately sparse - four over a month. The first two are short and urgent,
// as the owner asked, and must stay true: one prayer does not bring a garden
// back (lib/gardenFade). The last two carry an authenticated narration.
//
// ⚠️ Any narration added here must be sahih or hasan with a real citation, the
// same bar as data/hadith.ts. Do not add anything you have not verified.
const WIN_BACK_LADDER: { days: number; title: string; body: string }[] = [
  {
    days: 4,
    title: 'Your garden is decaying',
    body: 'Every prayer brings some back.',
  },
  {
    days: 8,
    title: 'Your garden needs you',
    body: "It's been over a week.",
  },
  {
    days: 15,
    title: 'Small and steady is enough',
    body: '"The most beloved deeds to Allah are the most consistent, even if few." - Bukhari & Muslim',
  },
  {
    days: 30,
    title: 'The door is always open',
    body: '"Despair not of the Mercy of Allah." - Qur\'an 39:53',
  },
];

export function useNotifications(
  timings: PrayerTimings | null,
  completedPrayers: Set<string>,
  deadlines: PrayerDeadlines | null = null,
  lastXPGainTimestamp?: number,
  hasGarden?: boolean,
  notifReady: boolean = true,
  /** Rolling window of upcoming days, so alerts stay right without the app being opened. */
  upcoming: ComputedDay[] | null = null,
  /** The day `completedPrayers` describes ('YYYY-MM-DD'); yesterday's until Fajr. */
  completedDay: string | null = null,
  /**
   * When the running rest period ends (epoch ms), or null when there is none.
   * Nothing is sent before then. What comes after it is booked straight away,
   * so reminders return by themselves even if the app is not opened that day.
   * The daily reflection reminder is left alone: it has its own switch and is
   * not a call to pray.
   */
  pausedUntil: number | null = null,
) {
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);
  const [reflectionReminderEnabled, setReflectionReminderEnabled] = useState(false);
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  // Scheduling runs one pass at a time, and only the newest matters. Passes used
  // to overlap: one that had started before a rest began could go on booking
  // alerts after the rest had cleared the queue.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const passRef = useRef(0);
  const enqueue = (job: () => Promise<void>): Promise<void> => {
    queueRef.current = queueRef.current.then(job).catch((error) => {
      console.error('Notification scheduling failed:', error);
    });
    return queueRef.current;
  };
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  // Request permissions once notifReady is true (i.e. after onboarding)
  useEffect(() => {
    if (!notifReady) return;

    registerForPushNotifications();
    loadNotificationPreference();
    loadReflectionReminderPreference();

    // Set up listeners for when notifications are received/tapped
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      console.log('Notification received:', notification);
    });

    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('Notification tapped:', response);
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [notifReady]);

  // Schedule prayer notifications whenever timings change, prayers are completed,
  // or a rest period starts, changes or ends
  useEffect(() => {
    if (notificationsEnabled && timings) requestPrayerSchedule();
  }, [timings, deadlines, completedPrayers, completedDay, notificationsEnabled, upcoming, pausedUntil]);

  // Schedule / reschedule decay notifications whenever last XP timestamp changes.
  // None during a rest: the garden does not fade then.
  useEffect(() => {
    if (!notificationsEnabled) return;
    if (lastXPGainTimestamp && hasGarden && pausedUntil === null) {
      enqueue(() => scheduleDecayNotifications(lastXPGainTimestamp));
    } else {
      enqueue(cancelDecayNotifications);
    }
  }, [lastXPGainTimestamp, hasGarden, notificationsEnabled, pausedUntil]);

  const loadNotificationPreference = async () => {
    try {
      const stored = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
      if (stored !== null) {
        setNotificationsEnabled(JSON.parse(stored));
      } else {
        // Default to enabled if permission granted
        setNotificationsEnabled(true);
      }
    } catch (error) {
      console.error('Error loading notification preference:', error);
    }
  };

  const loadReflectionReminderPreference = async () => {
    try {
      const stored = await AsyncStorage.getItem(REFLECTION_REMINDER_KEY);
      const enabled = stored !== null ? JSON.parse(stored) : false;
      setReflectionReminderEnabled(enabled);
      // Self-heal: earlier builds cancelled this reminder whenever prayer alerts
      // were rebuilt, leaving the switch on with nothing scheduled behind it.
      if (enabled) {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        if (!scheduled.some(n => n.identifier === REFLECTION_REMINDER_ID)) {
          const { status } = await Notifications.getPermissionsAsync();
          if (status === 'granted') await scheduleReflectionReminder();
        }
      }
    } catch (error) {
      console.error('Error loading reflection reminder preference:', error);
    }
  };

  // Schedule (or cancel) one daily local reflection reminder. Reuses the existing
  // notification permission - no new prompt beyond what prayer reminders already ask.
  const scheduleReflectionReminder = async () => {
    try {
      await Notifications.cancelScheduledNotificationAsync(REFLECTION_REMINDER_ID).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier: REFLECTION_REMINDER_ID,
        content: {
          title: 'Reflection of the day',
          body: 'Take a moment for today\'s ayah or hadith.',
          data: { type: 'reflection' },
          sound: 'default',
          ...(Platform.OS === 'android' && { channelId: 'prayer-reminders' }),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          hour: REFLECTION_REMINDER_HOUR,
          minute: 0,
          repeats: true,
        },
      });
    } catch (error) {
      console.error('Error scheduling reflection reminder:', error);
    }
  };

  const toggleReflectionReminder = async (enabled: boolean) => {
    if (enabled && permissionStatus !== 'granted') {
      const granted = await registerForPushNotifications();
      if (!granted) return;
    }
    setReflectionReminderEnabled(enabled);
    await AsyncStorage.setItem(REFLECTION_REMINDER_KEY, JSON.stringify(enabled));
    if (enabled) {
      await scheduleReflectionReminder();
    } else {
      await Notifications.cancelScheduledNotificationAsync(REFLECTION_REMINDER_ID).catch(() => {});
    }
  };

  const registerForPushNotifications = async () => {
    try {
      // Check existing permission
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      // Request permission if not already granted
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      setPermissionStatus(finalStatus);

      if (finalStatus !== 'granted') {
        console.log('Notification permission not granted');
        setNotificationsEnabled(false);
        return false;
      }

      // Set up Android notification channels
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('prayer-reminders', {
          name: 'Prayer Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#4ade80',
          sound: 'default',
        });
        await Notifications.setNotificationChannelAsync('garden-decay', {
          name: 'Garden Decay Alerts',
          importance: Notifications.AndroidImportance.DEFAULT,
          lightColor: '#f59e0b',
          sound: 'default',
        });
      }

      // Having permission is not the same as wanting reminders. This runs on
      // every launch, and it used to switch reminders back on each time, undoing
      // a user's choice to turn them off in Settings. Default to on only when
      // no choice has ever been saved.
      const savedChoice = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
      if (savedChoice === null) {
        setNotificationsEnabled(true);
        await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(true));
      }
      return true;
    } catch (error) {
      console.error('Error registering for notifications:', error);
      return false;
    }
  };

  const cancelDecayNotifications = async () => {
    try {
      await Notifications.cancelScheduledNotificationAsync(DECAY_WARN_ID).catch(() => {});
      await Notifications.cancelScheduledNotificationAsync(DECAY_CRITICAL_ID).catch(() => {});
    } catch (_) {}
  };

  const scheduleDecayNotifications = async (xpTimestamp: number) => {
    try {
      // Cancel existing decay notifications first
      await cancelDecayNotifications();

      const now = Date.now();
      const warnTime = xpTimestamp + 24 * 60 * 60 * 1000;  // 24h after last prayer
      const criticalTime = xpTimestamp + 48 * 60 * 60 * 1000; // 48h after last prayer

      // Only schedule if the trigger is in the future
      if (warnTime > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: DECAY_WARN_ID,
          content: {
            title: 'Keep your garden green',
            body: 'Mark your next prayer to keep it growing.',
            data: { type: 'decay-warning' },
            sound: 'default',
            ...(Platform.OS === 'android' && { channelId: 'garden-decay' }),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(warnTime),
          },
        });
      }

      if (criticalTime > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: DECAY_CRITICAL_ID,
          content: {
            title: 'Your garden is dying',
            body: 'Mark a prayer now to save it.',
            data: { type: 'decay-critical' },
            sound: 'default',
            ...(Platform.OS === 'android' && { channelId: 'garden-decay' }),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(criticalTime),
          },
        });
      }
    } catch (error) {
      console.error('Error scheduling decay notifications:', error);
    }
  };

  /**
   * Schedule one-off, individually-dated alerts for every prayer across the
   * rolling window.
   *
   * Each alarm is pinned to an absolute instant taken straight from the
   * calculation (`ComputedDay.instants`), so there is no wall-clock parsing here
   * and nothing to get wrong across DST or a timezone change.
   */
  const schedulePrayerStarts = async (
    window: ComputedDay[] | null,
    timings: PrayerTimings,
    completed: Set<string>,
    resumeAt: Date | null,
    isStale: () => boolean,
  ) => {
    const now = Date.now();

    // Icons are resolved once per prayer rather than once per prayer per day -
    // the window is 50 alarms and getPrayerIconUri touches the filesystem.
    const iconUris: Record<string, string | null> = {};
    if (Platform.OS === 'ios') {
      for (const prayer of PRAYER_ORDER) {
        iconUris[prayer] = await getPrayerIconUri(prayer);
      }
    }

    const buildContent = (prayer: string) => {
      const message = PRAYER_MESSAGES[prayer];
      const iconUri = iconUris[prayer];
      return {
        title: message.title,
        body: message.body,
        sound: 'default' as const,
        ...(iconUri && { attachments: [{ identifier: prayer, url: iconUri, type: null }] }),
        ...(Platform.OS === 'android' && { channelId: 'prayer-reminders' }),
      };
    };

    if (!window || window.length === 0) {
      if (resumeAt) return;
      // No window available (calculation failed). Fall back to today only, from
      // the wall-clock strings, so the user still gets today's alerts.
      for (const prayer of PRAYER_ORDER) {
        const timeStr = timings[prayer];
        if (!timeStr) continue;
        if (completed.has(prayer)) continue;
        const [h, m] = timeStr.split(':').map(Number);
        const date = new Date();
        date.setHours(h, m, 0, 0);
        if (date.getTime() <= now) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: `prayer-start-${prayer}-today`,
          content: { ...buildContent(prayer), data: { prayer, type: 'start' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        });
      }
      return;
    }

    const alerts = startAlerts(window, completed, completedDay, new Date(now), resumeAt);
    for (const { prayer, dayKey, at } of alerts) {
      if (isStale()) return;
      await Notifications.scheduleNotificationAsync({
        identifier: `prayer-start-${prayer}-${dayKey}`,
        content: {
          ...buildContent(prayer),
          // dayKey lets cancelPrayerNotification target just today's alert
          // instead of wiping the whole future window.
          data: { prayer, type: 'start', dayKey },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
    console.log(`Scheduled ${alerts.length} prayer alerts across ${window.length} days`);

    // ── Last call before the window runs dry ────────────────────────────────
    //
    // Alarms can only be booked a finite distance ahead (PRAYER_SCHEDULE_DAYS),
    // so once the last one above fires, this app goes silent until it is opened
    // again and the window is topped back up. The win-back ladder's next rung
    // isn't until day 15, which would leave a stretch where reminders have
    // quietly stopped and nothing says so.
    //
    // Placed at midday on the final day rather than after its Isha: it needs to
    // be seen and acted on, and the small offset keeps it clear of that day's
    // own Dhuhr alert. Any app open reschedules everything, so a regular user
    // never sees it.
    const lastDay = window[window.length - 1];
    const anchor = lastDay?.instants?.Dhuhr ?? lastDay?.instants?.Fajr;
    if (anchor && !isNaN(anchor.getTime())) {
      const at = new Date(anchor.getTime() + 30 * 60 * 1000);
      if (at.getTime() > Math.max(now, resumeAt?.getTime() ?? 0)) {
        try {
          await Notifications.scheduleNotificationAsync({
            identifier: 'prayer-window-expiry',
            content: {
              title: 'Time to top up your reminders',
              body: 'Open Grow Pray so your prayer times keep arriving on time.',
              data: { type: 'window-expiry' },
              sound: 'default',
              // Housekeeping, not a call to prayer - same lower-importance
              // channel as the win-back nudges.
              ...(Platform.OS === 'android' && { channelId: 'garden-decay' }),
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
          });
        } catch (error) {
          console.error('Failed to schedule window-expiry notice:', error);
        }
      }
    }
  };

  /**
   * (Re)book the win-back ladder from this moment.
   *
   * Called on every scheduling pass, and the pass cancels all non-decay
   * notifications first, so the effect is that every app open pushes the whole
   * ladder back out to its full length. A user who opens the app daily never
   * reaches even the first rung.
   */
  const scheduleWinBack = async (resumeAt: Date | null) => {
    // Counted from the end of a rest, if one is running: being away during it is
    // not drifting off.
    const from = Math.max(Date.now(), resumeAt?.getTime() ?? 0);
    for (const rung of WIN_BACK_LADDER) {
      try {
        await Notifications.scheduleNotificationAsync({
          identifier: `winback-${rung.days}`,
          content: {
            title: rung.title,
            body: rung.body,
            data: { type: 'winback', days: rung.days },
            sound: 'default',
            // Re-engagement, not a time-critical call to prayer - kept on the
            // lower-importance channel so it can never feel like an adhan alert.
            ...(Platform.OS === 'android' && { channelId: 'garden-decay' }),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(from + rung.days * 24 * 60 * 60 * 1000),
          },
        });
      } catch (error) {
        console.error(`Failed to schedule win-back day ${rung.days}:`, error);
      }
    }
  };

  /**
   * Say that reminders are back, at the moment a rest ends.
   *
   * Prayer alerts reach only PRAYER_SCHEDULE_DAYS ahead, so after a longer rest
   * this is the one thing that brings the app back. Worded so that nobody who
   * glances at the lock screen learns why they had stopped.
   */
  const scheduleResumeNotice = async (resumeAt: Date) => {
    await Notifications.scheduleNotificationAsync({
      identifier: 'reminders-resume',
      content: {
        title: 'Your reminders are back',
        body: 'Open Grow Pray to carry on where you left off.',
        data: { type: 'resume' },
        sound: 'default',
        ...(Platform.OS === 'android' && { channelId: 'garden-decay' }),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: resumeAt },
    });
  };

  // Queue a full rebuild from the current values. A pass that has been overtaken
  // by a newer one is skipped, or stops where it is.
  const requestPrayerSchedule = (): Promise<void> => {
    if (!timings) return Promise.resolve();
    const pass = ++passRef.current;
    const isStale = () => pass !== passRef.current;
    return enqueue(async () => {
      if (!isStale()) await schedulePrayerNotifications(timings, completedPrayers, deadlines, upcoming, isStale);
    });
  };

  const schedulePrayerNotifications = async (
    timings: PrayerTimings,
    completed: Set<string>,
    dl: PrayerDeadlines | null,
    window: ComputedDay[] | null,
    isStale: () => boolean,
  ) => {
    try {
      // Cancel only prayer-type notifications. The decay alerts and the daily
      // reflection reminder are scheduled elsewhere and are NOT rebuilt below,
      // so cancelling them here deletes them for good: the reflection reminder
      // used to vanish the first time a prayer was logged after switching it on.
      // The trial reminder (hooks/trialReminder) is set from the store, not here.
      const KEEP_TYPES = ['decay-warning', 'decay-critical', 'reflection', 'trial-reminder'];
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        scheduled
          .filter(n => !KEEP_TYPES.includes(n.content.data?.type as string))
          .map(n => Notifications.cancelScheduledNotificationAsync(n.identifier))
      );

      const now = new Date();
      const resumeAt = pausedUntil !== null && pausedUntil > now.getTime() ? new Date(pausedUntil) : null;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      // ── Prayer start alerts ────────────────────────────────────────────────
      //
      // Scheduled as individually-dated one-off alarms across a rolling window,
      // NOT as a daily repeating trigger. A repeating trigger fires at one fixed
      // wall-clock time forever, but prayer times move: Maghrib and Isha drift
      // ~2 min/day, so a repeating alarm set once is ~13 min wrong after a week
      // and a full hour wrong after a month. It only ever got corrected when the
      // user happened to open the app, which is exactly what users don't do.
      //
      // The window is refreshed on every launch, so in practice it is topped back
      // up to its full length long before it runs out.
      const second = readSecondReminders(await AsyncStorage.getItem(SECOND_REMINDERS_KEY).catch(() => null));
      const days = window?.slice(0, scheduleDays(second.length)) ?? null;
      await schedulePrayerStarts(days, timings, completed, resumeAt, isStale);
      if (isStale()) return;

      for (const { prayer, dayKey, at } of secondReminders(days, second, completed, completedDay ?? null, now, DEADLINE_WARNING_MINUTES, resumeAt)) {
        if (isStale()) return;
        await Notifications.scheduleNotificationAsync({
          identifier: `prayer-second-${prayer}-${dayKey}`,
          content: {
            ...(prayer === 'Isha' ? ISHA_LATER : deadlineMessage(prayer)),
            data: { prayer, type: 'deadline-warning', dayKey },
            sound: 'default',
            ...(Platform.OS === 'android' && { channelId: 'prayer-reminders' }),
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
        });
      }

      // Covers the stretch beyond the prayer window, where the app would
      // otherwise say nothing at all.
      await scheduleWinBack(resumeAt);

      if (resumeAt) {
        await scheduleResumeNotice(resumeAt);
        return; // no closing-soon warnings today: today is a rest day
      }

      // ── Deadline warnings (today only) ──────────────────────────────────────
      const scheduleDeadlineWarning = async (prayer: string, date: Date) => {
        await Notifications.scheduleNotificationAsync({
          identifier: `prayer-deadline-${prayer}`,
          content: {
            ...deadlineMessage(prayer),
            data: { prayer, type: 'deadline-warning' },
            sound: 'default',
            ...(Platform.OS === 'android' && { channelId: 'prayer-reminders' }),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
          },
        });
      };

      if (window && window.length > 0) {
        // From the absolute instants, like the start alerts above. Two things the
        // wall-clock version below got wrong: it never checked `completed`, so a
        // prayer already logged was still warned about ten minutes before its
        // window closed; and it compared the device's clock with times formatted
        // for the prayer location, so a manual city abroad was warned at the
        // wrong hour.
        for (const { prayer, at } of deadlineWarnings(window, completed, now, DEADLINE_WARNING_MINUTES, completedDay)) {
          if (isStale()) return;
          if (second.includes(prayer)) continue; // already booked above
          await scheduleDeadlineWarning(prayer, at);
        }
      } else {
        // No window (the calculation failed): today only, from the strings.
        for (let i = 0; i < PRAYER_ORDER.length; i++) {
          const prayer = PRAYER_ORDER[i];

          const timeStr = timings[prayer];
          if (!timeStr) continue;
          if (completed.has(prayer)) continue;

          const [hours, minutes] = timeStr.split(':').map(Number);
          const prayerStartMinutes = hours * 60 + minutes;

          // Use explicit deadlines if available, otherwise derive
          let prayerEndMinutes: number;
          if (dl && dl[prayer as keyof PrayerDeadlines]) {
            const dlStr = dl[prayer as keyof PrayerDeadlines];
            const [dlH, dlM] = dlStr.split(':').map(Number);
            prayerEndMinutes = dlH * 60 + dlM;
            if (prayer === 'Isha' && prayerEndMinutes < prayerStartMinutes) {
              prayerEndMinutes += 24 * 60;
            }
          } else {
            if (prayer === 'Fajr') {
              const sunriseStr = timings['Sunrise'];
              if (sunriseStr) {
                const [sunH, sunM] = sunriseStr.split(':').map(Number);
                prayerEndMinutes = sunH * 60 + sunM;
              } else {
                prayerEndMinutes = prayerStartMinutes + 90;
              }
            } else if (i < PRAYER_ORDER.length - 1) {
              const nextPrayer = PRAYER_ORDER[i + 1];
              const nextTimeStr = timings[nextPrayer];
              if (nextTimeStr) {
                const [nextHours, nextMins] = nextTimeStr.split(':').map(Number);
                prayerEndMinutes = nextHours * 60 + nextMins;
              } else {
                prayerEndMinutes = prayerStartMinutes + 120;
              }
            } else {
              const fajrTimeStr = timings['Fajr'];
              if (fajrTimeStr) {
                const [fajrHours, fajrMins] = fajrTimeStr.split(':').map(Number);
                prayerEndMinutes = 24 * 60 + fajrHours * 60 + fajrMins;
              } else {
                prayerEndMinutes = prayerStartMinutes + 180;
              }
            }
          }

          // Deadline warning - today only (time-sensitive, not repeating)
          const warningMinutes = prayerEndMinutes - DEADLINE_WARNING_MINUTES;
          if (warningMinutes > currentMinutes && warningMinutes < 24 * 60) {
            const warningDate = new Date();
            warningDate.setHours(Math.floor(warningMinutes / 60), warningMinutes % 60, 0, 0);
            await scheduleDeadlineWarning(prayer, warningDate);
          }
        }
      }
    } catch (error) {
      console.error('Error scheduling notifications:', error);
    }
  };

  const toggleNotifications = async (enabled: boolean) => {    if (enabled && permissionStatus !== 'granted') {
      const granted = await registerForPushNotifications();
      if (!granted) return;
    }

    setNotificationsEnabled(enabled);
    await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(enabled));

    if (!enabled) {
      // Cancel all scheduled notifications when disabled, after stopping any
      // pass still booking them
      passRef.current++;
      await enqueue(() => Notifications.cancelAllScheduledNotificationsAsync());
    } else {
      // cancelAll above (on a previous switch-off) took the reflection reminder
      // with it; put it back if the user still has it switched on.
      if (reflectionReminderEnabled) await scheduleReflectionReminder();
      // Re-schedule when enabled
      await requestPrayerSchedule();
    }
  };

  // Cancel notification for a specific prayer (call when prayer is completed)
  const cancelPrayerNotification = async (prayer: string) => {
    try {
      // Only today's alert. Prayer alerts are now scheduled across a rolling
      // window of future days, so matching on the prayer name alone would wipe
      // the next ten days of that prayer the moment the user ticked it off once.
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const notification of scheduled) {
        const data = notification.content.data;
        if (data?.prayer !== prayer) continue;
        // Deadline warnings and the today-only fallback carry no dayKey; both are
        // for today by construction, so cancelling them here is correct.
        if (data?.dayKey && data.dayKey !== completedDay) continue;
        await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        console.log(`Cancelled today's notification for ${prayer}`);
      }
    } catch (error) {
      console.error('Error cancelling notification:', error);
    }
  };

  // Test function to send notifications immediately (for testing only)
  const sendTestNotifications = async () => {
    try {
      // Test prayer start notification (fires in 5 seconds)
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Fajr has begun',
          body: 'Rise and shine! Time for your morning prayer.',
          data: { prayer: 'Fajr', type: 'start' },
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 5,
        },
      });

      // Test deadline warning notification (fires in 10 seconds)
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '10 min left for Dhuhr',
          body: 'Don\'t break your streak - complete Dhuhr now!',
          data: { prayer: 'Dhuhr', type: 'deadline-warning' },
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 10,
        },
      });

      console.log('Test notifications scheduled: Prayer start in 5s, Deadline warning in 10s');
    } catch (error) {
      console.error('Error sending test notifications:', error);
    }
  };

  return {
    notificationsEnabled,
    permissionStatus,
    toggleNotifications,
    cancelPrayerNotification,
    requestPermission: registerForPushNotifications,
    sendTestNotifications,
    reflectionReminderEnabled,
    toggleReflectionReminder,
  };
}
