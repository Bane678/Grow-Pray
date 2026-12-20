import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  dateFromDayNumber,
  dayNumberFromDateString,
  nextPerfectRun,
  restSpansFromStorage,
  REST_PERIOD_STORAGE_KEY,
  REST_HISTORY_STORAGE_KEY,
} from '../lib/prayerRecord';

// ─── Storage keys ───────────────────────────────────────────────────────────────
const PERFECT_DAYS_KEY = '@GrowPray:perfectDays';
const LAST_PERFECT_DATE_KEY = '@GrowPray:lastPerfectDate';

// ─── Multiplier tiers ───────────────────────────────────────────────────────────
const MULTIPLIER_TIERS = [
  { minDays: 60, multiplier: 2.0 },
  { minDays: 30, multiplier: 1.75 },
  { minDays: 14, multiplier: 1.5 },
  { minDays: 7, multiplier: 1.25 },
  { minDays: 0, multiplier: 1.0 },
];

/**
 * Get the XP multiplier for a given number of consecutive perfect days.
 */
export function getMultiplierForDays(days: number): number {
  for (const tier of MULTIPLIER_TIERS) {
    if (days >= tier.minDays) return tier.multiplier;
  }
  return 1.0;
}

/**
 * Get info about the next multiplier tier (for progress display).
 */
export function getNextTier(days: number): { daysNeeded: number; nextMultiplier: number } | null {
  // Find current tier index
  for (let i = 0; i < MULTIPLIER_TIERS.length; i++) {
    if (days >= MULTIPLIER_TIERS[i].minDays) {
      if (i === 0) return null; // Already at max
      return {
        daysNeeded: MULTIPLIER_TIERS[i - 1].minDays - days,
        nextMultiplier: MULTIPLIER_TIERS[i - 1].multiplier,
      };
    }
  }
  return null;
}

// ─── Hook ───────────────────────────────────────────────────────────────────────

export interface ConsistencyMultiplierResult {
  /** Number of consecutive days with all 5 prayers completed */
  perfectDays: number;
  /** Current XP multiplier (1.0× – 2.0×) */
  multiplier: number;
  /** Days until next tier upgrade, null if at max */
  nextTier: { daysNeeded: number; nextMultiplier: number } | null;
  /** Whether data has been loaded from storage */
  loaded: boolean;
  /** Call when all 5 prayers of a prayer day (a `toDateString()` string) are completed */
  recordPerfectDay: (day: string) => Promise<void>;
  /** Call when a prayer is missed (resets streak) */
  resetPerfectDays: () => Promise<void>;
  /** Call when a freeze covered the days before `day` - keeps the run alive without adding to it */
  preservePerfectDays: (day: string) => Promise<void>;
  /** Debug: set perfect days to any value */
  debugSetPerfectDays: (days: number) => Promise<void>;
}

export function useConsistencyMultiplier(): ConsistencyMultiplierResult {
  const [perfectDays, setPerfectDays] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // Load from storage on mount
  useEffect(() => {
    (async () => {
      try {
        // Shown as saved. Whether the run has been broken is not decided here:
        // that follows from a missed prayer, after a streak freeze has had the
        // chance to cover it. Deciding it here, on dates alone, zeroed the run
        // before the freeze that should have saved it was ever used.
        const storedDays = Number(JSON.parse((await AsyncStorage.getItem(PERFECT_DAYS_KEY)) ?? '0'));
        if (Number.isFinite(storedDays)) setPerfectDays(storedDays);
      } catch (e) {
        console.error('Failed to load consistency multiplier:', e);
      }
      setLoaded(true);
    })();
  }, []);

  const recordPerfectDay = useCallback(async (day: string) => {
    const [lastCounted, restRaw, restHistoryRaw] = await Promise.all([
      AsyncStorage.getItem(LAST_PERFECT_DATE_KEY),
      AsyncStorage.getItem(REST_PERIOD_STORAGE_KEY),
      AsyncStorage.getItem(REST_HISTORY_STORAGE_KEY),
    ]);
    const newDays = nextPerfectRun(perfectDays, lastCounted, day, restSpansFromStorage(restRaw, restHistoryRaw));
    if (newDays === null) return; // this day has already been counted
    setPerfectDays(newDays);
    await AsyncStorage.setItem(PERFECT_DAYS_KEY, JSON.stringify(newDays));
    await AsyncStorage.setItem(LAST_PERFECT_DATE_KEY, day);
  }, [perfectDays]);

  const resetPerfectDays = useCallback(async () => {
    setPerfectDays(0);
    await AsyncStorage.setItem(PERFECT_DAYS_KEY, JSON.stringify(0));
    // Don't clear LAST_PERFECT_DATE_KEY - it's fine as stale
  }, []);

  const debugSetPerfectDays = useCallback(async (days: number) => {
    setPerfectDays(days);
    await AsyncStorage.setItem(PERFECT_DAYS_KEY, JSON.stringify(days));
    // Set last perfect date to today so it doesn't expire
    await AsyncStorage.setItem(LAST_PERFECT_DATE_KEY, new Date().toDateString());
  }, []);

  const multiplier = getMultiplierForDays(perfectDays);
  const nextTier = getNextTier(perfectDays);

  const preservePerfectDays = useCallback(async (day: string) => {
    // The freeze covered everything up to yesterday, so yesterday becomes the
    // last counted day. The run itself does not grow, and completing all five
    // today still counts.
    const today = dayNumberFromDateString(day);
    if (today === null) return;
    const last = dayNumberFromDateString(await AsyncStorage.getItem(LAST_PERFECT_DATE_KEY));
    if (last !== null && last >= today - 1) return;
    await AsyncStorage.setItem(LAST_PERFECT_DATE_KEY, dateFromDayNumber(today - 1).toDateString());
  }, []);

  return {
    perfectDays,
    multiplier,
    nextTier,
    loaded,
    recordPerfectDay,
    resetPerfectDays,
    preservePerfectDays,
    debugSetPerfectDays,
  };
}
