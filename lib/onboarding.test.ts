import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRESH, STEPS, clock12, niyyahText, readProgress, readSecondReminders, readyLines, secondReminderPrayers, type Progress } from './onboarding.ts';
import { computeUpcomingDays, scheduleDays, secondReminders } from './prayerCalc.ts';

const p = (c: Partial<Progress>): Progress => ({ ...FRESH, ...c });

test('there are fifteen steps, planting before any question and Premium last', () => {
  assert.equal(STEPS.length, 15);
  assert.ok(STEPS.indexOf('plant') < STEPS.indexOf('hardest'));
  assert.deepEqual(STEPS.slice(-2), ['premium', 'lastLook']);
});

test('progress comes back exactly as it was saved', () => {
  const full = p({
    step: 'times', goal: 'fajr', planted: true, plantedAt: 1700000000000, hardest: 'Asr', blockers: ['waking_up', 'busy'], name: 'Maryam',
    gender: 'female', madhab: 'hanafi', location: 'granted', reminders: 'denied', marked: { prayer: 'Asr', answeredAt: 1700000000001 },
    later: true, watered: true,
  });
  assert.deepEqual(readProgress(JSON.stringify(full)), full);
});

test('damaged or unknown progress starts again instead of breaking', () => {
  for (const raw of [null, undefined, '', '{', '7', '[]', '{"step":"somewhere"}']) assert.deepEqual(readProgress(raw), FRESH);
  const odd = readProgress(JSON.stringify({ ...FRESH, step: 'you', goal: 'fajr', blockers: ['nonsense', 'busy'], hardest: 'Lunch', gender: 'x', marked: { prayer: 'Asr' } }));
  assert.deepEqual([odd.step, odd.blockers, odd.hardest, odd.gender, odd.marked], ['you', ['busy'], null, null, null]);
});

test('nobody lands past the planting without an intention', () => {
  assert.equal(readProgress(JSON.stringify({ ...FRESH, step: 'ready' })).step, 'niyyah');
  assert.equal(readProgress(JSON.stringify({ ...FRESH, step: 'ayah' })).step, 'ayah');
});

test('the intention reads as a sentence', () => {
  assert.equal(niyyahText('character'), 'I intend to come back to my prayers.');
  assert.equal(niyyahText(null), '');
});

test('second reminders follow the hardest prayer, and Fajr when waking is the trouble', () => {
  assert.deepEqual(secondReminderPrayers(p({ hardest: 'Asr' })), ['Asr']);
  assert.deepEqual(secondReminderPrayers(p({ hardest: 'Asr', blockers: ['waking_up'] })), ['Asr', 'Fajr']);
  assert.deepEqual(secondReminderPrayers(p({ hardest: 'Fajr', blockers: ['waking_up'] })), ['Fajr']);
  assert.deepEqual(secondReminderPrayers(p({ hardest: 'all' })), []);
  assert.deepEqual(readSecondReminders('["Asr","Nope"]'), ['Asr']);
  assert.deepEqual(readSecondReminders('oops'), []);
  assert.deepEqual(readSecondReminders(null), []);
});

test('the summary only promises reminders to someone who allowed them', () => {
  const text = (c: Partial<Progress>) => readyLines(p(c)).map((l) => l.text).join('|');
  assert.match(text({ hardest: 'Fajr', reminders: 'granted' }), /A second reminder before Fajr ends/);
  assert.match(text({ hardest: 'Isha', reminders: 'granted' }), /an hour after Isha begins/);
  assert.match(text({ hardest: 'all', reminders: 'granted' }), /A reminder as each prayer begins/);
  assert.doesNotMatch(text({ hardest: 'Fajr', reminders: 'denied' }), /eminder/);
  assert.match(text({ gender: 'female' }), /Period Mode/);
  assert.doesNotMatch(text({ gender: 'male' }), /Period Mode/);
});

test('times read as they do in the rest of the app', () => {
  assert.deepEqual(['00:05', '06:23', '12:04', '15:57'].map(clock12), ['12:05am', '6:23am', '12:04pm', '3:57pm']);
});

const LONDON = { lat: 51.5074, lng: -0.1278, methodKey: 'UK' as const, madhab: 'standard' as const, timezone: 'Europe/London' };

test('a second Fajr reminder is booked for every day ahead, ten minutes before sunrise', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const days = computeUpcomingDays({ ...LONDON, now }, 8);
  const got = secondReminders(days, ['Fajr'], new Set(), null, now, 10);
  assert.equal(got.length, 7); // today's has gone
  for (const g of got) {
    const day = days.find((d) => d.dayKey === g.dayKey)!;
    assert.equal(day.instants.Sunrise.getTime() - g.at.getTime(), 10 * 60_000);
  }
});

test('a second reminder is not booked for a prayer already marked, or during a rest', () => {
  const now = new Date('2026-12-22T12:30:00Z');
  const days = computeUpcomingDays({ ...LONDON, now }, 8);
  const today = days[0].dayKey;
  const all = secondReminders(days, ['Asr'], new Set(), today, now, 10);
  assert.equal(all.length, 8);
  assert.equal(secondReminders(days, ['Asr'], new Set(['Asr']), today, now, 10).length, 7);
  const resume = new Date('2026-12-26T00:00:00Z');
  assert.ok(secondReminders(days, ['Asr'], new Set(), today, now, 10, resume).every((g) => g.at > resume));
});

test('Isha’s second reminder comes in the evening, not before dawn', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const days = computeUpcomingDays({ ...LONDON, now }, 2);
  const [first] = secondReminders(days, ['Isha'], new Set(), null, now, 10);
  assert.equal(first.at.getTime() - days[0].instants.Isha.getTime(), 60 * 60_000);
});

test('everything booked together stays under the 64 that iOS keeps', () => {
  // Today's other warnings (4), the top up note, the win back ladder (4), two garden alerts, the reflection and the trial reminder.
  const others = 4 + 1 + 4 + 2 + 1 + 1;
  for (const n of [0, 1, 2]) assert.ok(scheduleDays(n) * (5 + n) + others <= 64, `${n} second reminders`);
});
