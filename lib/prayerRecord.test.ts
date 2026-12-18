// Run with:  npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKED_PRAYERS,
  dayNumberFromDateString,
  dayNumberFromDate,
  daysSinceRecord,
  detectMissedPrayers,
} from './prayerRecord.ts';

const ALL = [...TRACKED_PRAYERS];
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0, 0);
const record = (date: Date, prayers: string[]) => ({ date: date.toDateString(), prayers });

test('a record saved today never reports a missed prayer, on any day of the week', () => {
  // The regression: toDateString() starts with the weekday, so string comparison
  // judged a record from today "older than yesterday" on most weekdays.
  for (let offset = 0; offset < 28; offset++) {
    const day = at(2026, 12, 7 + offset);
    for (const prayers of [ALL, ['Fajr'], []]) {
      assert.deepEqual(
        detectMissedPrayers(record(day, prayers), at(2026, 12, 7 + offset, 23)),
        [],
        `${day.toDateString()} with ${prayers.length} logged`,
      );
    }
  }
});

test('the exact dates that failed before: 14, 17 and 18 December 2026', () => {
  for (const d of [14, 15, 16, 17, 18]) {
    assert.deepEqual(detectMissedPrayers(record(at(2026, 12, d), ALL), at(2026, 12, d, 21)), []);
  }
});

test("yesterday's record reports exactly the prayers it lacks", () => {
  const yesterday = at(2026, 12, 17);
  const now = at(2026, 12, 18, 9);
  assert.deepEqual(detectMissedPrayers(record(yesterday, ALL), now), []);
  assert.deepEqual(detectMissedPrayers(record(yesterday, ['Fajr', 'Dhuhr', 'Maghrib']), now), ['Asr', 'Isha']);
  assert.deepEqual(detectMissedPrayers(record(yesterday, []), now), ALL);
});

test('a record older than yesterday reports all five', () => {
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 16), ALL), at(2026, 12, 18)), ALL);
  assert.deepEqual(detectMissedPrayers(record(at(2026, 11, 1), ALL), at(2026, 12, 18)), ALL);
});

test('month, year and leap-day boundaries count as one day apart', () => {
  const cases: [Date, Date][] = [
    [at(2026, 11, 30), at(2026, 12, 1)],
    [at(2026, 12, 31), at(2027, 1, 1)],
    [at(2028, 2, 28), at(2028, 2, 29)],
    [at(2028, 2, 29), at(2028, 3, 1)],
    [at(2027, 2, 28), at(2027, 3, 1)],
  ];
  for (const [saved, now] of cases) {
    assert.equal(daysSinceRecord(record(saved, []), now), 1, `${saved.toDateString()} -> ${now.toDateString()}`);
    assert.deepEqual(detectMissedPrayers(record(saved, ['Fajr', 'Dhuhr', 'Asr', 'Maghrib']), now), ['Isha']);
  }
});

test('just before and just after midnight are different days', () => {
  const saved = record(new Date(2026, 11, 17, 23, 59), ALL);
  assert.equal(daysSinceRecord(saved, new Date(2026, 11, 17, 23, 59, 59)), 0);
  assert.equal(daysSinceRecord(saved, new Date(2026, 11, 18, 0, 0, 1)), 1);
  assert.deepEqual(detectMissedPrayers(saved, new Date(2026, 11, 18, 0, 0, 1)), []);
});

test('a record dated in the future (clock moved back) reports nothing', () => {
  assert.deepEqual(detectMissedPrayers(record(at(2026, 12, 20), []), at(2026, 12, 18)), []);
});

test('missing or unreadable records never report a miss', () => {
  const now = at(2026, 12, 18);
  assert.deepEqual(detectMissedPrayers(null, now), []);
  assert.deepEqual(detectMissedPrayers(undefined, now), []);
  for (const date of ['', 'not a date', '2026-12-17', 'Thu Foo 17 2026', 'Thu Dec 99 2026']) {
    assert.deepEqual(detectMissedPrayers({ date, prayers: [] }, now), [], `"${date}"`);
  }
  assert.deepEqual(detectMissedPrayers({ date: 42 as unknown as string, prayers: [] }, now), []);
});

test('a record with a malformed prayer list is treated as empty, not fatal', () => {
  const saved = { date: at(2026, 12, 17).toDateString(), prayers: null as unknown as string[] };
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 18)), ALL);
});

test('day numbers advance by one per day across a whole year, including DST changes', () => {
  let previous = dayNumberFromDate(at(2026, 1, 1));
  for (let i = 1; i < 366; i++) {
    const day = new Date(2026, 0, 1 + i, 12);
    const n = dayNumberFromDate(day);
    assert.equal(n, previous + 1, day.toDateString());
    assert.equal(dayNumberFromDateString(day.toDateString()), n, day.toDateString());
    previous = n;
  }
});

test('a prayer made up late is still missed on time: it does not keep the streak', () => {
  // Dhuhr was made up after its window, so it sits in `madeUp`, not `prayers`.
  const saved = { date: at(2026, 12, 17).toDateString(), prayers: ['Fajr', 'Asr', 'Maghrib', 'Isha'], madeUp: ['Dhuhr'] };
  assert.deepEqual(detectMissedPrayers(saved, at(2026, 12, 18, 9)), ['Dhuhr']);
});
