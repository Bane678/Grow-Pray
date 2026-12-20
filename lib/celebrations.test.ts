import test from 'node:test';
import assert from 'node:assert/strict';
import {
  streakMilestone, bonusReached, nextBonus, formatMultiplier, newlyFlourished,
  dayNumberOfKey, keyOfDayNumber, weekStart, buildWeekRecap, recapDue, recapTitle, recapBestLine,
  welcomeBackDue, freezeCoverage, mergeFreezeLog, freezeSavedLine, enqueue, PRAYERS,
  type RecapInput, type CelebrationKind,
} from './celebrations.ts';

const day = (k: string) => dayNumberOfKey(k)!;
const all = [...PRAYERS];
const noRest = () => false;

test('streak milestones are 7, 30 and 100 days', () => {
  assert.equal(streakMilestone(7)?.coins, 50);
  assert.equal(streakMilestone(30)?.span, 'for a month');
  assert.equal(streakMilestone(100)?.coins, 500);
  assert.equal(streakMilestone(8), null);
  assert.equal(streakMilestone(0), null);
});

test('the bonus goes up only on the day a level is reached', () => {
  assert.deepEqual(bonusReached(6, 7), { days: 7, multiplier: 1.25 });
  assert.deepEqual(bonusReached(13, 14), { days: 14, multiplier: 1.5 });
  assert.deepEqual(bonusReached(59, 60), { days: 60, multiplier: 2 });
  assert.equal(bonusReached(7, 8), null);
  assert.equal(bonusReached(7, 7), null);   // the same day counted again
  assert.equal(bonusReached(8, 0), null);   // a run reset
  assert.deepEqual(nextBonus(3), { daysNeeded: 4, multiplier: 1.25, atDays: 7 });
  assert.deepEqual(nextBonus(7), { daysNeeded: 7, multiplier: 1.5, atDays: 14 });
  assert.equal(nextBonus(60), null);
  assert.equal(formatMultiplier(1.25), '1.25x');
  assert.equal(formatMultiplier(1.5), '1.5x');
  assert.equal(formatMultiplier(2), '2x');
});

test('a tree flourishes once, when its XP crosses 175', () => {
  const planted = { '3,4': { type: 'Oak', plantedAtXP: 100 }, '5,5': { type: 'Palm', plantedAtXP: 250 } };
  assert.deepEqual(newlyFlourished(planted, 270, 280), [['3,4', 'Oak']]);
  assert.deepEqual(newlyFlourished(planted, 280, 290), []);       // already flourished
  assert.deepEqual(newlyFlourished(planted, 0, 280), [['3,4', 'Oak']]);
  assert.deepEqual(newlyFlourished(planted, 280, 270), []);       // XP going down never fires
});

test('day keys round-trip and weeks start on Saturday', () => {
  assert.equal(keyOfDayNumber(day('2026-12-20')), '2026-12-20');
  assert.equal(keyOfDayNumber(weekStart(day('2026-12-19'))), '2026-12-19'); // a Saturday
  assert.equal(keyOfDayNumber(weekStart(day('2026-12-20'))), '2026-12-19'); // Sunday
  assert.equal(keyOfDayNumber(weekStart(day('2026-12-25'))), '2026-12-19'); // Friday
  assert.equal(keyOfDayNumber(weekStart(day('2026-12-26'))), '2026-12-26');
});

function week(overrides: Partial<RecapInput> = {}): RecapInput {
  // Saturday 12 to Friday 18 December, every prayer, then a few gaps.
  const history: Record<string, string[]> = {};
  for (let d = day('2026-12-01'); d <= day('2026-12-18'); d++) history[keyOfDayNumber(d)] = all;
  history['2026-12-14'] = ['Fajr', 'Dhuhr', 'Maghrib', 'Isha'];       // Asr missed Monday
  history['2026-12-16'] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib'];        // Isha covered by a freeze
  history['2026-12-17'] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib'];        // Isha made up
  return {
    history,
    timing: { '2026-12-17': { Isha: 'madeUp' } },
    freezes: { '2026-12-16': ['Isha'] },
    isRestDay: noRest,
    ...overrides,
  };
}

test('the recap counts what was prayed, and marks freezes and make-ups', () => {
  const r = buildWeekRecap(week(), day('2026-12-12'));
  assert.equal(r.startKey, '2026-12-12');
  assert.equal(r.endKey, '2026-12-18');
  assert.equal(r.prayed, 32);
  assert.equal(r.possible, 35);
  assert.equal(r.perfectDays, 4);
  assert.equal(r.days[2].marks.Asr, 'missed');
  assert.equal(r.days[4].marks.Isha, 'freeze');
  assert.equal(r.days[5].marks.Isha, 'madeUp');
  assert.deepEqual(r.days.map(d => d.letter), ['S', 'S', 'M', 'T', 'W', 'T', 'F']);
  assert.equal(r.best?.prayer, 'Fajr');
  assert.equal(r.best?.bestYet, false); // last week was every day as well
  assert.equal(recapTitle(r), 'A strong week');
  assert.equal(recapBestLine(r), 'Fajr every day. Your most regular prayer.');
});

test('rest days are left out of the recap, never counted as missed', () => {
  const rest = (d: number) => d >= day('2026-12-14') && d <= day('2026-12-16');
  const r = buildWeekRecap(week({ isRestDay: rest, history: { ...week().history, '2026-12-14': [], '2026-12-15': [], '2026-12-16': [] } }), day('2026-12-12'));
  assert.equal(r.days[2].marks.Fajr, 'rest');
  assert.equal(r.possible, 20);
  assert.equal(r.prayed, 19);
});

test('days before someone started are not counted against them', () => {
  const history = { '2026-12-16': all, '2026-12-17': all, '2026-12-18': ['Fajr'] };
  const r = buildWeekRecap({ history, timing: {}, freezes: {}, isRestDay: noRest }, day('2026-12-12'));
  assert.equal(r.days[0].marks.Fajr, 'none');
  assert.equal(r.possible, 15);
  assert.equal(r.prayed, 11);
});

test('a better week than any before is called out', () => {
  const history: Record<string, string[]> = {};
  for (let d = day('2026-12-05'); d <= day('2026-12-11'); d++) history[keyOfDayNumber(d)] = d % 2 ? ['Fajr'] : [];
  for (let d = day('2026-12-12'); d <= day('2026-12-18'); d++) history[keyOfDayNumber(d)] = ['Fajr', 'Dhuhr'];
  const r = buildWeekRecap({ history, timing: {}, freezes: {}, isRestDay: noRest }, day('2026-12-12'));
  assert.equal(r.best?.bestYet, true);
  assert.equal(recapBestLine(r), 'Fajr every day. Your best week for Fajr yet.');
});

test('the recap shows once, in the week after, and only for a used week', () => {
  const input = week();
  assert.equal(recapDue(input, day('2026-12-19'), null)?.endKey, '2026-12-18');
  assert.equal(recapDue(input, day('2026-12-23'), null)?.endKey, '2026-12-18');
  assert.equal(recapDue(input, day('2026-12-19'), '2026-12-18'), null);
  assert.equal(recapDue(input, day('2026-12-18'), null)?.endKey, '2026-12-11'); // Friday: the week before
  const newUser = { history: { '2026-12-18': ['Fajr'] }, timing: {}, freezes: {}, isRestDay: noRest };
  assert.equal(recapDue(newUser, day('2026-12-19'), null), null);
});

test('welcome back follows a whole day away, once', () => {
  const input = { history: { '2026-12-15': all, '2026-12-16': ['Fajr'] }, timing: {}, isRestDay: noRest };
  assert.equal(welcomeBackDue(input, day('2026-12-17'), null), null);          // yesterday counts as here
  assert.equal(welcomeBackDue(input, day('2026-12-18'), null), '2026-12-16');
  assert.equal(welcomeBackDue(input, day('2026-12-25'), '2026-12-16'), null);  // already shown
  assert.equal(welcomeBackDue({ history: {}, timing: {}, isRestDay: noRest }, day('2026-12-18'), null), null);
  const resting = { ...input, isRestDay: (d: number) => d === day('2026-12-17') };
  assert.equal(welcomeBackDue(resting, day('2026-12-18'), null), null);        // the gap was a rest day
});

test('freeze coverage and the log it goes into', () => {
  assert.deepEqual(freezeCoverage(day('2026-12-16'), day('2026-12-17'), ['Isha']), { '2026-12-16': ['Isha'] });
  assert.deepEqual(Object.keys(freezeCoverage(day('2026-12-14'), day('2026-12-17'), ['Asr'])), ['2026-12-14', '2026-12-15', '2026-12-16']);
  const merged = mergeFreezeLog({ '2026-09-01': ['Fajr'], '2026-12-01': ['Asr'] }, { '2026-12-16': ['Isha'] }, day('2026-12-17'));
  assert.deepEqual(Object.keys(merged).sort(), ['2026-12-01', '2026-12-16']);
  assert.equal(freezeSavedLine(['Isha'], 0), 'You missed Isha yesterday, so a streak freeze kept your streaks going.');
  assert.equal(freezeSavedLine(['Asr', 'Isha'], 0), 'You missed Asr and Isha yesterday, so a streak freeze kept your streaks going.');
  assert.equal(freezeSavedLine(['Fajr', 'Asr', 'Isha'], 0), 'You missed 3 prayers yesterday, so a streak freeze kept your streaks going.');
  assert.equal(freezeSavedLine(all, 2), 'You were away, so a streak freeze kept your streaks going.');
});

test('screens queue in a fixed order, and a bonus stands in for the perfect day', () => {
  const k = (kind: CelebrationKind) => ({ kind });
  let q = enqueue([], k('flourished'));
  q = enqueue(q, k('perfectDay'));
  q = enqueue(q, k('streak'));
  assert.deepEqual(q.map(x => x.kind), ['streak', 'perfectDay', 'flourished']);
  q = enqueue(q, k('bonus'));
  assert.deepEqual(q.map(x => x.kind), ['streak', 'bonus', 'flourished']);
  q = enqueue(q, k('perfectDay'));
  assert.deepEqual(q.map(x => x.kind), ['streak', 'bonus', 'flourished']);
  q = enqueue(q, k('freezeSaved'));
  assert.equal(q[0].kind, 'freezeSaved');
});
