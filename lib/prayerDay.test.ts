// Run with:  npm test
//
// A day of prayers runs from Fajr to Fajr. These pin everything that depends on
// where one day ends and the next begins: the Isha logged after midnight, the
// missed-prayer check, a change of city, the perfect-day run, and which alerts
// are booked. Each "used to" below is a way 1.0 lost somebody's progress.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeUpcomingDays,
  deadlineWarnings,
  prayerDayAt,
  startAlerts,
  PRAYER_SCHEDULE_DAYS,
  type ComputeInput,
} from './prayerCalc.ts';
import {
  TRACKED_PRAYERS,
  dateFromDayNumber,
  dayKeyFromDateString,
  dayNumberFromDateString,
  detectMissedPrayers,
  nextPerfectRun,
  readRecord,
  rollRecord,
  type DayRecord,
  type RestSpan,
} from './prayerRecord.ts';

const ALL = [...TRACKED_PRAYERS];
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toDateString();
const rec = (date: string, prayers: string[], extra: Partial<DayRecord> = {}): DayRecord =>
  ({ date, prayers, madeUp: [], prayerDay: true, ...extra });
/** What the app does with a day that has just ended. */
const missedOn = (closed: DayRecord | null, today: string, rests: RestSpan[] = []) =>
  closed ? detectMissedPrayers(closed, dateFromDayNumber(dayNumberFromDateString(today)!), rests) : [];

// ─── prayerDayAt ────────────────────────────────────────────────────────────────

test('the prayer day turns over at Fajr, not at midnight', () => {
  const fajr = '06:20';
  assert.equal(prayerDayAt(new Date(2026, 11, 19, 23, 59), fajr), day(2026, 12, 19));
  assert.equal(prayerDayAt(new Date(2026, 11, 20, 0, 30), fajr), day(2026, 12, 19));
  assert.equal(prayerDayAt(new Date(2026, 11, 20, 6, 19), fajr), day(2026, 12, 19));
  assert.equal(prayerDayAt(new Date(2026, 11, 20, 6, 20), fajr), day(2026, 12, 20));
  assert.equal(prayerDayAt(new Date(2027, 0, 1, 2, 0), fajr), day(2026, 12, 31));
});

test("a chosen city turns over at its own Fajr, whatever the phone's clock says", () => {
  // 00:30 UTC on the 20th is 19:30 on the 19th in New York. This used to clear
  // the day at the phone's midnight, in the middle of the New York evening.
  assert.equal(prayerDayAt(new Date('2026-12-20T00:30:00Z'), '05:55', 'America/New_York'), day(2026, 12, 19));
  assert.equal(prayerDayAt(new Date('2026-12-20T10:54:00Z'), '05:55', 'America/New_York'), day(2026, 12, 19));
  assert.equal(prayerDayAt(new Date('2026-12-20T10:56:00Z'), '05:55', 'America/New_York'), day(2026, 12, 20));
});

test('day keys match the calendar everywhere in the world', () => {
  const original = process.env.TZ;
  try {
    for (const tz of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/New_York']) {
      process.env.TZ = tz;
      const value = new Date(2026, 11, 19, 12).toDateString();
      assert.equal(dayKeyFromDateString(value), '2026-12-19', tz);
      assert.equal(dateFromDayNumber(dayNumberFromDateString(value)!).toDateString(), value, tz);
    }
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
  assert.equal(dayKeyFromDateString(null), null);
});

// ─── rollRecord ─────────────────────────────────────────────────────────────────

test('opened at half past midnight with Isha still open: nothing closes, nothing is missed', () => {
  // This used to report Isha as missed, spending a freeze or the streak.
  const held = rec(day(2026, 12, 19), ['Fajr', 'Dhuhr', 'Asr', 'Maghrib']);
  const { record, closed } = rollRecord(held, prayerDayAt(new Date(2026, 11, 20, 0, 30), '06:20'));
  assert.equal(record, held);
  assert.equal(closed, null);
});

test('Isha logged after midnight counts for the day it belongs to', () => {
  const held = rec(day(2026, 12, 19), ALL);
  const { record, closed } = rollRecord(held, day(2026, 12, 20));
  assert.deepEqual(record.prayers, []);
  assert.deepEqual(missedOn(closed, day(2026, 12, 20)), []);
});

test('at Fajr an unfinished day closes with exactly the prayers it lacks, once', () => {
  const held = rec(day(2026, 12, 19), ['Fajr', 'Asr', 'Maghrib']);
  const first = rollRecord(held, day(2026, 12, 20));
  assert.deepEqual(missedOn(first.closed, day(2026, 12, 20)), ['Dhuhr', 'Isha']);
  assert.equal(rollRecord(first.record, day(2026, 12, 20)).closed, null);
});

test('days away report all five; a rest covering them reports none', () => {
  const { closed } = rollRecord(rec(day(2026, 12, 10), ALL), day(2026, 12, 14));
  assert.deepEqual(missedOn(closed, day(2026, 12, 14)), ALL);
  const rests = [{ start: new Date(2026, 11, 11, 9).getTime(), end: new Date(2026, 11, 16, 9).getTime() }];
  assert.deepEqual(missedOn(closed, day(2026, 12, 14), rests), []);
});

test('a first record is empty and closes nothing', () => {
  assert.deepEqual(rollRecord(null, day(2026, 12, 20)), { record: rec(day(2026, 12, 20), []), closed: null });
});

test('changing city on the same day keeps what was logged', () => {
  // This used to wipe the day.
  const held = rec(day(2026, 12, 20), ['Fajr', 'Dhuhr']);
  assert.equal(rollRecord(held, day(2026, 12, 20)).record, held);
});

test('a city already on the next day, and back again: nothing is lost either way', () => {
  const london = rec(day(2026, 12, 19), ['Fajr', 'Dhuhr', 'Asr', 'Maghrib'], { madeUp: [] });
  const tokyo = rollRecord(london, day(2026, 12, 20)).record;
  assert.deepEqual(tokyo.prayers, []);
  const tokyoLogged = { ...tokyo, prayers: ['Fajr'] };
  const back = rollRecord(tokyoLogged, day(2026, 12, 19));
  assert.deepEqual(back.record.prayers, london.prayers);
  assert.equal(back.closed, null);
  // London then reaches the 20th for itself: the Fajr logged there is still held.
  const next = rollRecord(back.record, day(2026, 12, 20));
  assert.deepEqual(next.record.prayers, ['Fajr']);
  assert.deepEqual(missedOn(next.closed, day(2026, 12, 20)), ['Isha']);
});

test("a city still on yesterday keeps today's prayers on screen", () => {
  const held = rec(day(2026, 12, 20), ['Fajr']);
  assert.equal(rollRecord(held, day(2026, 12, 19)).record, held);
});

test('a phone clock set weeks ahead and then corrected does not freeze the record', () => {
  const { record, closed } = rollRecord(rec(day(2027, 1, 20), []), day(2026, 12, 20));
  assert.equal(record.date, day(2026, 12, 20));
  assert.equal(closed, null);
});

// ─── readRecord: what version 1.0 left in storage ───────────────────────────────

const legacy = (date: string, prayers: string[]) => JSON.stringify({ date, prayers });

test('updating in the middle of a day keeps that day', () => {
  const today = day(2026, 12, 20);
  const read = readRecord(legacy(today, ['Fajr', 'Dhuhr']), today)!;
  assert.equal(read.shifted, false);
  assert.deepEqual(rollRecord(read.record, today).record.prayers, ['Fajr', 'Dhuhr']);
});

test('a 1.0 record from after midnight is moved to the day it belongs to', () => {
  // Isha logged at 00:30 on the 20th; 1.0 stamped it "20th" with all five in it.
  // Read as the 20th it would show today's five prayers as already done.
  const read = readRecord(legacy(day(2026, 12, 20), ALL), day(2026, 12, 19))!;
  assert.equal(read.shifted, true);
  assert.equal(read.record.date, day(2026, 12, 19));
  assert.deepEqual(rollRecord(read.record, day(2026, 12, 20)).record.prayers, []);
});

test('a record survives being saved and read back', () => {
  const { record } = rollRecord(rec(day(2026, 12, 19), ['Fajr'], { madeUp: ['Dhuhr'] }), day(2026, 12, 20));
  // No Fajr reset on file, as after this version: it must not be shifted again.
  assert.deepEqual(readRecord(JSON.stringify(record), null), { record, shifted: false });
});

test('unreadable storage is no record at all', () => {
  for (const raw of [null, '', 'nonsense', 'null', '[]', '5', '{"date":7,"prayers":[]}']) {
    assert.equal(readRecord(raw, null), null, String(raw));
  }
  assert.deepEqual(readRecord(legacy(day(2026, 12, 20), null as unknown as string[]), day(2026, 12, 20))!.record.prayers, []);
});

// ─── nextPerfectRun ─────────────────────────────────────────────────────────────

test("reopening before Fajr does not count yesterday's five again", () => {
  // This used to count it as a new day, on top of a run that had not loaded: 60 became 1.
  assert.equal(nextPerfectRun(60, day(2026, 12, 19), day(2026, 12, 19), []), null);
});

test('the run grows day by day and starts again after a gap', () => {
  assert.equal(nextPerfectRun(6, day(2026, 12, 19), day(2026, 12, 20), []), 7);
  assert.equal(nextPerfectRun(6, day(2026, 12, 18), day(2026, 12, 20), []), 1);
  assert.equal(nextPerfectRun(0, null, day(2026, 12, 20), []), 1);
});

test('a rest in between does not break the run', () => {
  const rests = [{ start: new Date(2026, 11, 11, 9).getTime(), end: new Date(2026, 11, 18, 9).getTime() }];
  assert.equal(nextPerfectRun(14, day(2026, 12, 10), day(2026, 12, 19), rests), 15);
  assert.equal(nextPerfectRun(14, day(2026, 12, 10), day(2026, 12, 20), rests), 1);
});

// ─── startAlerts ────────────────────────────────────────────────────────────────

const LONDON: ComputeInput = {
  lat: 51.5074, lng: -0.1278, timezone: 'Europe/London', methodKey: 'UK', madhab: 'standard',
};
const windowAt = (now: Date) => computeUpcomingDays({ ...LONDON, now }, PRAYER_SCHEDULE_DAYS);

test("logging Isha after midnight leaves the new day's alerts in place", () => {
  // This used to silence all five until the app was next opened.
  const now = new Date('2026-12-20T00:30:00Z');
  const window = windowAt(now);
  const today = startAlerts(window, new Set(ALL), '2026-12-19', now).filter(a => a.dayKey === '2026-12-20');
  assert.deepEqual(today.map(a => a.prayer), ALL);
  assert.equal(deadlineWarnings(window, new Set(ALL), now, 10, '2026-12-19').length, 4);
});

test('a prayer logged today gets no alert today, but does tomorrow', () => {
  const now = new Date('2026-12-20T09:00:00Z');
  const asr = startAlerts(windowAt(now), new Set(['Asr']), '2026-12-20', now).filter(a => a.prayer === 'Asr');
  assert.equal(asr[0].dayKey, '2026-12-21');
  assert.equal(asr.length, PRAYER_SCHEDULE_DAYS - 1);
});

test('during a rest: silence until it ends, then alerts without the app being opened', () => {
  const now = new Date('2026-12-20T09:00:00Z');
  const ends = new Date('2026-12-25T09:00:00Z');
  const alerts = startAlerts(windowAt(now), new Set(), '2026-12-20', now, ends);
  assert.ok(alerts.every(a => a.at > ends));
  assert.equal(alerts[0].prayer, 'Dhuhr');
  assert.equal(alerts[0].dayKey, '2026-12-25');
});

test('a rest longer than the window books no prayer alerts at all', () => {
  const now = new Date('2026-12-20T09:00:00Z');
  assert.deepEqual(startAlerts(windowAt(now), new Set(), null, now, new Date('2027-01-19T09:00:00Z')), []);
  assert.deepEqual(startAlerts(null, new Set(), null, now), []);
});
