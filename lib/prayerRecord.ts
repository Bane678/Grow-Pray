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

// ─── Rest periods ───────────────────────────────────────────────────────────────
//
// A rest period (travel, illness, menstruation) promises that streaks, the
// consistency multiplier and garden decay all stand still. Hiding the prayer bar
// is not enough to keep that promise: every loss in the app is worked out from
// "how long since X", so each of those sums has to leave rest time out.
//
// A span is stored as epoch milliseconds. For a rest still running, `end` is
// its planned end; callers that measure elapsed time clip to "now" themselves.

export interface RestSpan {
  start: number;
  end: number;
}

/** AsyncStorage keys. The active rest, and the finished ones kept for reference. */
export const REST_PERIOD_STORAGE_KEY = '@GrowPray:restPeriod';
export const REST_HISTORY_STORAGE_KEY = '@GrowPray:restHistory';

/** Rests kept in history. Enough to cover any gap the app still reasons about. */
export const REST_HISTORY_LIMIT = 6;

function spanFrom(value: unknown): RestSpan | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  // Active rests are stored as { startDate, endDate } ISO strings; history
  // entries as { start, end } numbers. Accept either.
  const start = typeof v.start === 'number' ? v.start : Date.parse(String(v.startDate ?? ''));
  const end = typeof v.end === 'number' ? v.end : Date.parse(String(v.endDate ?? ''));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return { start, end };
}

/**
 * Every rest the app knows about, from the raw strings in storage: the active
 * rest (if any) and the history of finished ones. Anything unreadable is
 * dropped rather than thrown on.
 */
export function restSpansFromStorage(activeRaw: string | null, historyRaw: string | null): RestSpan[] {
  const spans: RestSpan[] = [];
  try {
    const history = historyRaw ? JSON.parse(historyRaw) : [];
    if (Array.isArray(history)) {
      for (const entry of history) {
        const span = spanFrom(entry);
        if (span) spans.push(span);
      }
    }
  } catch { /* unreadable history - ignore */ }
  try {
    const active = activeRaw ? spanFrom(JSON.parse(activeRaw)) : null;
    if (active) spans.push(active);
  } catch { /* unreadable active rest - ignore */ }
  return spans;
}

/** History with a finished rest appended, oldest dropped past the limit. */
export function appendRestToHistory(history: RestSpan[], finished: RestSpan): RestSpan[] {
  return [...history, finished].slice(-REST_HISTORY_LIMIT);
}

/**
 * Whether a calendar day (a day number) falls inside any rest. The day a rest
 * starts and the day it ends both count in full: someone who begins resting at
 * 3pm is not asked to account for that morning.
 */
export function isDayExcused(day: number, rests: readonly RestSpan[]): boolean {
  return rests.some(r => day >= dayNumberFromDate(new Date(r.start)) && day <= dayNumberFromDate(new Date(r.end)));
}

/** True when every day from `fromDay` to `toDay` inclusive is excused. An empty range is true. */
export function allDaysExcused(fromDay: number, toDay: number, rests: readonly RestSpan[]): boolean {
  for (let day = fromDay; day <= toDay; day++) {
    if (!isDayExcused(day, rests)) return false;
  }
  return true;
}

/** Milliseconds of rest inside [fromMs, toMs]. Overlapping rests are not counted twice. */
export function restOverlapMs(fromMs: number, toMs: number, rests: readonly RestSpan[]): number {
  if (!(toMs > fromMs)) return 0;
  const clipped = rests
    .map(r => ({ start: Math.max(r.start, fromMs), end: Math.min(r.end, toMs) }))
    .filter(r => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let cursor = fromMs;
  for (const r of clipped) {
    const start = Math.max(r.start, cursor);
    if (r.end > start) {
      total += r.end - start;
      cursor = r.end;
    }
  }
  return total;
}

/**
 * Prayers whose streak is in question when the app opens.
 *
 *   - record from today (or, after a clock change, the future): nothing missed
 *   - record from yesterday: whichever of the five it does not contain
 *   - record older than yesterday: all five - a whole day passed unlogged
 *   - no record, or an unreadable one: nothing. A new user has missed nothing,
 *     and corrupt data must never cost anyone a streak.
 *
 * Days inside a rest period are left out of that reckoning entirely. If every
 * day since the record is a rest day, nothing is missed however long ago it was.
 */
export function detectMissedPrayers(
  saved: SavedPrayerRecord | null | undefined,
  now: Date,
  rests: readonly RestSpan[] = [],
): string[] {
  const age = daysSinceRecord(saved, now);
  if (age === null || age <= 0) return [];
  const today = dayNumberFromDate(now);
  const savedDay = today - age;

  // Whole days that passed with nothing logged at all (none when age is 1).
  if (!allDaysExcused(savedDay + 1, today - 1, rests)) return [...TRACKED_PRAYERS];

  // Only the record's own day is left to account for.
  if (isDayExcused(savedDay, rests)) return [];
  const done = new Set(Array.isArray(saved!.prayers) ? saved!.prayers : []);
  return TRACKED_PRAYERS.filter(prayer => !done.has(prayer));
}
