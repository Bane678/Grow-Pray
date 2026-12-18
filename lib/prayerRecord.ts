// ─── Which of yesterday's prayers went unlogged ─────────────────────────────────
//
// Free of React and react-native imports so it runs under plain Node
// (see prayerRecord.test.ts).
//
// The completed-prayers record is stored as { date, prayers } where `date` is a
// `Date.prototype.toDateString()` string such as "Fri Dec 18 2026". Those strings
// begin with the weekday name, so they do NOT sort chronologically: comparing
// them with `<` asks whether "Fri" comes before "Thu" in the alphabet. The old
// check did exactly that, and on most days of the week it concluded that a
// record saved TODAY was "older than yesterday" - flagging all five prayers as
// missed on every reopen, which then spent a streak freeze or reset the streaks.
// Everything here compares real calendar days instead.

export const TRACKED_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

export interface SavedPrayerRecord {
  /** `toDateString()` of the device-local day the record was last written. */
  date: string;
  prayers: string[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A day number that increases by exactly 1 per calendar day, from a
 * `toDateString()` string. Parsed by hand: engines are only required to parse
 * ISO strings, and Hermes is not guaranteed to accept this format.
 * Returns null for anything that is not a well-formed date string.
 */
export function dayNumberFromDateString(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{1,2}) (\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (month < 0 || day < 1 || day > 31) return null;
  return Math.round(Date.UTC(year, month, day) / 86_400_000);
}

/** The same day number for a Date, read on the device's local calendar. */
export function dayNumberFromDate(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/**
 * Whole calendar days between the saved record and `now`. 0 = same day,
 * 1 = the record is yesterday's. Null when the record cannot be read.
 */
export function daysSinceRecord(saved: SavedPrayerRecord | null | undefined, now: Date): number | null {
  if (!saved) return null;
  const savedDay = dayNumberFromDateString(saved.date);
  if (savedDay === null) return null;
  return dayNumberFromDate(now) - savedDay;
}

/**
 * Prayers whose streak is in question when the app opens.
 *
 *   - record from today (or, after a clock change, the future): nothing missed
 *   - record from yesterday: whichever of the five it does not contain
 *   - record older than yesterday: all five - a whole day passed unlogged
 *   - no record, or an unreadable one: nothing. A new user has missed nothing,
 *     and corrupt data must never cost anyone a streak.
 */
export function detectMissedPrayers(saved: SavedPrayerRecord | null | undefined, now: Date): string[] {
  const age = daysSinceRecord(saved, now);
  if (age === null || age <= 0) return [];
  if (age === 1) {
    const done = new Set(Array.isArray(saved!.prayers) ? saved!.prayers : []);
    return TRACKED_PRAYERS.filter(prayer => !done.has(prayer));
  }
  return [...TRACKED_PRAYERS];
}
