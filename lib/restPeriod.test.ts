// Run with:  npm test
//
// Rest Period promises that streaks, the consistency multiplier and garden decay
// all pause. These tests pin the three sums that promise depends on, plus the
// monthly Premium freeze grant.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKED_PRAYERS,
  detectMissedPrayers,
  restSpansFromStorage,
  appendRestToHistory,
  isDayExcused,
  allDaysExcused,
  restOverlapMs,
  dayNumberFromDate,
  REST_HISTORY_LIMIT,
  type RestSpan,
} from './prayerRecord.ts';
import { monthKey, monthlyFreezesDue } from './premiumFreezes.ts';

const ALL = [...TRACKED_PRAYERS];
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min, 0, 0);
const record = (date: Date, prayers: string[]) => ({ date: date.toDateString(), prayers });
const rest = (start: Date, end: Date): RestSpan => ({ start: start.getTime(), end: end.getTime() });
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ─── Streaks across a rest ──────────────────────────────────────────────────────

test('a seven-day rest: reopening during it reports nothing missed', () => {
  // Last logged on the 10th (all five), rest starts on the 11th for 7 days.
  const saved = record(at(2026, 12, 10), ALL);
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 18, 9))];
  for (let d = 11; d <= 18; d++) {
    assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, d, 20), rests), [], `opened on the ${d}th`);
  }
});

test('without the rest, the same gap costs every streak', () => {
  const saved = record(at(2026, 12, 10), ALL);
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 14), []), ALL);
});

test('the first open after a rest has ended is still protected', () => {
  // The rest is over and archived; the record is from before it began.
  const saved = record(at(2026, 12, 10), ALL);
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 18, 9))];
  // Opened later on the day the rest ended: nothing missed.
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 18, 21), rests), []);
  // Opened the day after it ended, having logged nothing since: the end day
  // itself is excused in full, so still nothing.
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 19, 8), rests), []);
  // Two days after it ended with nothing logged: the 19th was an ordinary day.
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 20, 8), rests), ALL);
});

test('prayers missed BEFORE the rest began are still counted', () => {
  // Only Fajr logged on the 9th; rest starts on the 11th. The 10th was an
  // ordinary day with nothing logged.
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 18, 9))];
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 9), ['Fajr']), at(2026, 12, 15), rests), ALL);
  // Record from the 10th with Asr and Isha unlogged, rest from the 11th: those
  // two are owed, nothing from the rest days is.
  assert.deepEqual(
    detectMissedPrayers(record(at(2026, 12, 10), ['Fajr', 'Dhuhr', 'Maghrib']), at(2026, 12, 15), rests),
    ['Asr', 'Isha'],
  );
});

test('the day a rest starts is excused in full, whatever the hour', () => {
  // Rest begun at 3pm on the 11th with only Fajr logged that morning.
  const rests = [rest(at(2026, 12, 11, 15), at(2026, 12, 14, 15))];
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 11), ['Fajr']), at(2026, 12, 12), rests), []);
});

test('a rest ended early protects only the days it actually ran', () => {
  // Planned for 7 days from the 11th, ended early on the 13th.
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 13, 10))];
  const saved = record(at(2026, 12, 10), ALL);
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 14, 8), rests), []);
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 15, 8), rests), ALL);
});

test('two rests back to back cover the whole gap between them', () => {
  const rests = [
    rest(at(2026, 12, 11, 9), at(2026, 12, 14, 9)),
    rest(at(2026, 12, 15, 9), at(2026, 12, 18, 9)),
  ];
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 10), ALL), at(2026, 12, 18, 20), rests), []);
});

test('a rest across a month and year boundary is counted day by day', () => {
  const rests = [rest(at(2026, 12, 29, 9), at(2027, 1, 3, 9))];
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 28), ALL), at(2027, 1, 3, 20), rests), []);
  assert.ok(allDaysExcused(dayNumberFromDate(at(2026, 12, 29)), dayNumberFromDate(at(2027, 1, 3)), rests));
  assert.equal(isDayExcused(dayNumberFromDate(at(2027, 1, 4)), rests), false);
  assert.equal(isDayExcused(dayNumberFromDate(at(2026, 12, 28)), rests), false);
});

test('an empty range of days counts as excused; a single ordinary day does not', () => {
  assert.equal(allDaysExcused(10, 9, []), true);
  assert.equal(allDaysExcused(10, 10, []), false);
});

// ─── Reading rests back from storage ────────────────────────────────────────────

test('active and archived rests are both read from storage', () => {
  const active = JSON.stringify({ startDate: at(2026, 12, 15).toISOString(), endDate: at(2026, 12, 22).toISOString(), frozenStreak: 4 });
  const history = JSON.stringify([{ start: at(2026, 11, 1).getTime(), end: at(2026, 11, 4).getTime() }]);
  const spans = restSpansFromStorage(active, history);
  assert.equal(spans.length, 2);
  assert.deepEqual(spans[0], { start: at(2026, 11, 1).getTime(), end: at(2026, 11, 4).getTime() });
  assert.deepEqual(spans[1], { start: at(2026, 12, 15).getTime(), end: at(2026, 12, 22).getTime() });
});

test('missing, corrupt or back-to-front rest data is ignored, never fatal', () => {
  assert.deepEqual(restSpansFromStorage(null, null), []);
  assert.deepEqual(restSpansFromStorage('not json', '{also not'), []);
  assert.deepEqual(restSpansFromStorage('{"startDate":"nope","endDate":"nope"}', '"a string"'), []);
  assert.deepEqual(restSpansFromStorage(null, JSON.stringify([{ start: 10, end: 5 }, null, 7, { start: 1, end: 2 }])), [{ start: 1, end: 2 }]);
});

test('history keeps only the most recent rests', () => {
  let history: RestSpan[] = [];
  for (let i = 0; i < REST_HISTORY_LIMIT + 3; i++) history = appendRestToHistory(history, { start: i, end: i + 1 });
  assert.equal(history.length, REST_HISTORY_LIMIT);
  assert.equal(history[history.length - 1].start, REST_HISTORY_LIMIT + 2);
  assert.equal(history[0].start, 3);
});

// ─── Garden decay clock ─────────────────────────────────────────────────────────

test('rest time is taken out of the decay clock', () => {
  const lastXp = at(2026, 12, 10, 20).getTime();
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 18, 9))];
  // Mid-rest: only the 13 hours before the rest began have counted.
  const midRest = at(2026, 12, 15, 12).getTime();
  assert.equal(midRest - lastXp - restOverlapMs(lastXp, midRest, rests), 13 * HOUR);
  // Two hours after it ended: 13 + 2 hours, not eight days.
  const after = at(2026, 12, 18, 11).getTime();
  assert.equal(after - lastXp - restOverlapMs(lastXp, after, rests), 15 * HOUR);
});

test('rest outside the measured stretch does not count, and partial overlap is clipped', () => {
  const rests = [rest(at(2026, 12, 11, 9), at(2026, 12, 18, 9))];
  assert.equal(restOverlapMs(at(2026, 12, 1).getTime(), at(2026, 12, 5).getTime(), rests), 0);
  assert.equal(restOverlapMs(at(2026, 12, 20).getTime(), at(2026, 12, 25).getTime(), rests), 0);
  assert.equal(restOverlapMs(at(2026, 12, 17, 9).getTime(), at(2026, 12, 25, 9).getTime(), rests), DAY);
  assert.equal(restOverlapMs(5, 5, rests), 0);
  assert.equal(restOverlapMs(9, 5, rests), 0);
});

test('overlapping rests are not counted twice', () => {
  const rests = [
    rest(at(2026, 12, 11, 0), at(2026, 12, 14, 0)),
    rest(at(2026, 12, 13, 0), at(2026, 12, 16, 0)),
  ];
  assert.equal(restOverlapMs(at(2026, 12, 10, 0).getTime(), at(2026, 12, 20, 0).getTime(), rests), 5 * DAY);
});

// ─── Monthly Premium freezes ────────────────────────────────────────────────────

test('freezes are owed once per calendar month', () => {
  assert.equal(monthlyFreezesDue(null, at(2026, 12, 18)), true);
  assert.equal(monthlyFreezesDue(undefined, at(2026, 12, 18)), true);
  assert.equal(monthlyFreezesDue('2026-11', at(2026, 12, 1, 0, 1)), true);
  assert.equal(monthlyFreezesDue('2026-12', at(2026, 12, 1, 0, 1)), false);
  assert.equal(monthlyFreezesDue('2026-12', at(2026, 12, 31, 23, 59)), false);
  assert.equal(monthlyFreezesDue('2026-12', at(2027, 1, 1, 0, 0)), true);
});

test('winding the clock forward and back cannot mint a second grant', () => {
  // Granted while the clock said February 2027, then set back to December 2026.
  assert.equal(monthlyFreezesDue('2027-02', at(2026, 12, 18)), false);
  assert.equal(monthlyFreezesDue('2027-02', at(2027, 2, 20)), false);
  assert.equal(monthlyFreezesDue('2027-02', at(2027, 3, 1)), true);
});

test('an unreadable stored month is treated as never granted', () => {
  for (const bad of ['', 'December', '2026-13', '2026-1', '26-12']) {
    assert.equal(monthlyFreezesDue(bad, at(2026, 12, 18)), true, `"${bad}"`);
  }
});

test('month keys are zero-padded and sort in calendar order', () => {
  assert.equal(monthKey(at(2026, 1, 5)), '2026-01');
  assert.equal(monthKey(at(2026, 12, 31, 23, 59)), '2026-12');
  assert.ok(monthKey(at(2026, 9, 1)) < monthKey(at(2026, 10, 1)));
  assert.ok(monthKey(at(2026, 12, 1)) < monthKey(at(2027, 1, 1)));
});
