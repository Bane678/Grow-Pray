// ─── Monthly Premium streak freezes ─────────────────────────────────────────────
//
// Free of React and react-native imports so it runs under plain Node
// (see premiumFreezes.test.ts).
//
// Premium is sold with "3 free streak freezes every month". Until this file
// existed nothing granted them: the number appeared on the paywall and in
// PREMIUM_LIMITS and nowhere else.

/** 'YYYY-MM' on the device's local calendar. Sorts chronologically as a string. */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Whether this month's freezes are still owed.
 *
 * Owed when nothing has ever been granted, or the last grant was in an EARLIER
 * month. A last grant dated in a later month (the clock was wound forward, then
 * back) is not owed again, so changing the date cannot mint freezes.
 */
export function monthlyFreezesDue(lastGrantMonth: string | null | undefined, now: Date): boolean {
  if (!lastGrantMonth || !MONTH_KEY.test(lastGrantMonth)) return true;
  return lastGrantMonth < monthKey(now);
}
