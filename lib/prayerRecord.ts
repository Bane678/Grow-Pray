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

// ─── The day's record, and turning it over at Fajr ──────────────────────────────
//
// `date` is a PRAYER day (Fajr to Fajr, see prayerDayAt in prayerCalc.ts), not
// the calendar date the phone happened to show. Records written by 1.0 used the
// calendar date; `prayerDay: true` marks the ones that do not.

export interface DayRecord extends SavedPrayerRecord {
  madeUp: string[];
  prayerDay: true;
  /** The record this one replaced, kept so that a change of city can go back. */
  prev?: { date: string; prayers: string[]; madeUp: string[] };
}

const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string') : [];

export function freshRecord(date: string): DayRecord {
  return { date, prayers: [], madeUp: [], prayerDay: true };
}

/** Local noon on a day number. Noon so that clock changes cannot move the date. */
export function dateFromDayNumber(day: number): Date {
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), 12);
}

/** 'YYYY-MM-DD' for a `toDateString()` string, or null if it is not one. */
export function dayKeyFromDateString(value: unknown): string | null {
  const day = dayNumberFromDateString(value);
  return day === null ? null : new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The stored record, whatever wrote it. Null if there is none or it is unreadable.
 *
 * 1.0 stamped a prayer logged between midnight and Fajr with the new calendar
 * date, so that one record can be a day ahead of the prayers inside it. It is
 * recognisable because 1.0 also noted each Fajr reset: a record dated on a day
 * whose Fajr was never reached belongs to the day before. `shifted` says that
 * happened; such a record is a guess, so it must never cost anyone a streak.
 */
export function readRecord(
  raw: string | null,
  lastFajrReset: string | null,
): { record: DayRecord; shifted: boolean } | null {
  let value: Record<string, unknown>;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
  const day = dayNumberFromDateString(value?.date);
  if (day === null) return null;
  const record: DayRecord = {
    date: value.date as string,
    prayers: names(value.prayers),
    madeUp: names(value.madeUp),
    prayerDay: true,
  };
  if (value.prayerDay === true) {
    const prev = value.prev as Record<string, unknown> | undefined;
    if (dayNumberFromDateString(prev?.date) !== null) {
      record.prev = { date: prev!.date as string, prayers: names(prev!.prayers), madeUp: names(prev!.madeUp) };
    }
    return { record, shifted: false };
  }
  if (lastFajrReset === record.date) return { record, shifted: false };
  return { record: { ...record, date: dateFromDayNumber(day - 1).toDateString() }, shifted: true };
}

/**
 * The record for `today` (a prayer day), given the one held so far.
 *
 *   - same day: the very same object back
 *   - a new day has begun: an empty record, and `closed` is the day that ended,
 *     for the missed-prayer check
 *   - the day went BACKWARDS by one, which is what choosing a city further west
 *     does: the earlier day's record if it is still held, otherwise what was
 *     logged stays on screen until that city catches up. Never a wipe.
 */
export function rollRecord(
  held: DayRecord | null,
  today: string,
): { record: DayRecord; closed: DayRecord | null } {
  const todayNumber = dayNumberFromDateString(today);
  const heldNumber = dayNumberFromDateString(held?.date);
  if (!held || heldNumber === null || todayNumber === null) return { record: freshRecord(today), closed: null };
  if (heldNumber === todayNumber) return { record: held, closed: null };

  const { date, prayers, madeUp } = held;
  const next: DayRecord = {
    ...(held.prev?.date === today ? { ...held.prev, prayerDay: true as const } : freshRecord(today)),
    prev: { date, prayers, madeUp },
  };
  if (heldNumber < todayNumber) return { record: next, closed: held };
  if (held.prev?.date === today) return { record: next, closed: null };
  // More than a day ahead is a phone clock that was wrong and has been put right.
  if (heldNumber - todayNumber > 1) return { record: freshRecord(today), closed: null };
  return { record: held, closed: null };
}

/**
 * The run of perfect days (all five on time) after `day` is completed.
 * Null when that day has already been counted.
 *
 * The run carries on if the last counted day was yesterday, or if every day
 * since was inside a rest. A day a streak freeze covered is written down as the
 * last counted day without adding to the run, so it carries on through that too.
 */
export function nextPerfectRun(
  run: number,
  lastCounted: string | null,
  day: string,
  rests: readonly RestSpan[],
): number | null {
  const today = dayNumberFromDateString(day);
  const last = dayNumberFromDateString(lastCounted);
  if (today === null) return null;
  if (last === null) return 1;
  if (last >= today) return null;
  return allDaysExcused(last + 1, today - 1, rests) ? run + 1 : 1;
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
