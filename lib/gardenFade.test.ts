import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterPrayer, fadedDays, fadeEdge, fadeStep, loadClock, ringFade } from './gardenFade.ts';

const DAY = 86400000;
const NOW = new Date(2026, 11, 24, 14, 20).getTime();
/** The rings of a garden with three around the middle, edge first. */
const rings = (days: number) => [0, 1, 2].map((r) => ringFade(r, fadeStep(fadedDays(0, days))));

test('nothing fades during the first day', () => {
  for (const d of [0, 0.5, 0.99, 1]) assert.deepEqual(rings(d), ['none', 'none', 'none']);
});

test('one ring turns patchy, then goes bare as the next one starts, every two days', () => {
  assert.deepEqual(rings(1.1), ['patchy', 'none', 'none']);
  assert.deepEqual(rings(2.9), ['patchy', 'none', 'none']);
  assert.deepEqual(rings(3), ['bare', 'patchy', 'none']);
  assert.deepEqual(rings(5), ['bare', 'bare', 'patchy']);
  assert.deepEqual(rings(7), ['bare', 'bare', 'bare']);
  assert.deepEqual(rings(400), ['bare', 'bare', 'bare']);
});

test('ground past the edge is left as it is', () => {
  for (const d of [0, 2, 9]) assert.equal(ringFade(-1, fadeStep(fadedDays(0, d))), 'none');
});

test('fading starts at the edge people can see, or at the last ring that has grown', () => {
  assert.equal(fadeEdge(10, 7), 3); // plenty of XP, but a free garden stops at 7 by 7
  assert.equal(fadeEdge(2, 7), 2);
  assert.equal(fadeEdge(0, 5), 0);
});

/** How many prayers, one after another, it takes to bring a garden back. */
const prayersToHeal = (quiet: number, edge: number) => {
  let faded = fadedDays(0, quiet), n = 0;
  while (faded > 0) { faded = afterPrayer(faded, edge); n++; }
  return n;
};

test('each prayer undoes one day, so a garden is earned back', () => {
  assert.equal(prayersToHeal(1, 3), 0);
  assert.equal(prayersToHeal(2, 3), 1);
  assert.equal(prayersToHeal(3, 3), 2);
  assert.equal(prayersToHeal(7, 3), 6);
  // Bare, then patchy, then green: a ring never skips the middle step.
  const ring = [6, 5, 4, 3, 2, 1, 0].map((f) => ringFade(1, fadeStep(f)));
  assert.deepEqual(ring, ['bare', 'bare', 'bare', 'patchy', 'patchy', 'none', 'none']);
});

test('a long time away costs no more than a fully faded garden does', () => {
  assert.equal(prayersToHeal(400, 3), 6);
  assert.equal(prayersToHeal(400, 10), 20);
});

test('one prayer a day is enough to bring a garden back', () => {
  let faded = fadedDays(0, 7);
  for (let day = 0; day < 6; day++) faded = afterPrayer(fadedDays(faded, 1), 3);
  assert.equal(faded, 0);
});

test('a garden from before the fix starts its clock the first time it is opened', () => {
  const old = { lastXPGainTimestamp: NOW - 40 * DAY, gridSize: 7 };
  assert.deepEqual(loadClock(old, NOW), { lastXPGainTimestamp: NOW, gridSize: 7, clockKept: true, fadeCarried: 0 });
  assert.equal(loadClock({} as typeof old, NOW).lastXPGainTimestamp, NOW);
});

test('after that, opening the app leaves the clock alone', () => {
  const kept = { lastXPGainTimestamp: NOW - 4 * DAY, clockKept: true };
  assert.equal(loadClock(kept, NOW), kept);
  assert.equal(loadClock(loadClock(kept, NOW), NOW + DAY), kept);
});

test('a clock from the future, after the phone date was wrong, is put right', () => {
  assert.equal(loadClock({ lastXPGainTimestamp: NOW + 9 * DAY, clockKept: true }, NOW).lastXPGainTimestamp, NOW);
});

// Loading the saved XP looks like a jump from 0. Counting it as a prayer is what
// stopped every garden from fading, so the hook has to be told when it has landed.
test('the garden is told when the saved XP has loaded, and waits for it', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const hook = readFileSync(new URL('../hooks/useGardenState.ts', import.meta.url), 'utf8');
  assert.match(app, /useGardenState\([\s\S]{0,300}?restSpans, prayerState\.stateLoaded\)/);
  assert.match(hook, /if \(loading \|\| !xpLoaded\) return;\s+const before = prevXPRef\.current;/);
});
