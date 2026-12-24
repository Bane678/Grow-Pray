import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AHEAD_TREES, GREEN_XP, GROWN_XP, daysAhead, gardenLine, keptBetween, keptLine, niyyahDay, niyyahDue, plantedDay, readNiyyah, recapNiyyah,
  shortNiyyah, xpAhead, type Niyyah,
  FLOURISH_XP, dayNumberOfKey,
} from './celebrations.ts';
import { NIYYAHS } from './onboarding.ts';
import { DEAD_TREE_GRID, deadTreeStands } from './deadTrees.ts';

const day = (k: string) => dayNumberOfKey(k)!;
const at = new Date(2026, 11, 1, 22, 30).getTime();
const n = (goalId = 'character', text = 'I intend to come back to my prayers.'): Niyyah => ({ goalId, text, plantedAt: at });
const noRest = () => false;
const ALL = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

test('day 1 is the day it was planted, however late, and day 30 is the last', () => {
  assert.equal(plantedDay(n()), day('2026-12-01'));
  assert.equal(niyyahDay(n(), day('2026-12-01')), 1);
  assert.equal(niyyahDay(n(), day('2026-12-30')), 30);
  assert.equal(gardenLine(n(), day('2026-12-04')), 'Day 4 of 30: come back to my prayers');
  assert.equal(gardenLine(n(), day('2026-12-31')), null);
});

test('it is marked once, after its thirtieth day, and again for a new one', () => {
  assert.equal(niyyahDue(n(), day('2026-12-30'), null), false);
  assert.equal(niyyahDue(n(), day('2026-12-31'), null), true);
  assert.equal(niyyahDue(n(), day('2026-12-31'), String(at)), false);
  assert.equal(niyyahDue({ ...n(), plantedAt: at + 1 }, day('2027-02-01'), String(at)), true);
  assert.equal(niyyahDue(null, day('2027-02-01'), null), false);
});

test('every niyyah has a short form, and an older one falls back to its own words', () => {
  for (const x of NIYYAHS) assert.doesNotMatch(shortNiyyah({ goalId: x.id, text: '' }), /intend|^$/);
  assert.equal(shortNiyyah({ goalId: 'old', text: 'I intend to pray in the masjid.' }), 'pray in the masjid');
});

test('damaged storage is no niyyah, not a crash', () => {
  for (const raw of [null, undefined, '', '{', '7', '{"text":""}', '{"text":"x"}']) assert.equal(readNiyyah(raw), null);
  assert.equal(readNiyyah(JSON.stringify(n()))?.text, n().text);
});

test('what was kept leaves out rest days and never tells anyone off', () => {
  const history = { '2026-12-01': ['Isha'], '2026-12-02': ALL, '2026-12-03': ['Fajr'] };
  const k = keptBetween({ history, isRestDay: (d) => d === day('2026-12-04') }, day('2026-12-01'), day('2026-12-05'));
  assert.deepEqual(k, { prayed: 7, possible: 20, fajr: 2, perfectDays: 1, daysPrayed: 3, days: 4 });
  assert.equal(keptLine('fajr', k), 'You prayed Fajr on 2 days.');
  assert.equal(keptLine('5_on_time', k), 'You prayed all five on 1 day.');
  assert.equal(keptLine('character', k), 'You came back to 7 prayers.');
  assert.equal(keptLine('focus', k), 'You logged 7 prayers.');
  assert.equal(keptLine('fajr', { ...k, fajr: 0 }), 'You logged 7 prayers.');
  assert.equal(keptLine('fajr', { ...k, fajr: 0, prayed: 0 }), null);
});

test('the recap names it only for weeks inside its thirty days', () => {
  const input = { history: { '2026-11-30': ALL, '2026-12-02': ['Fajr'] }, isRestDay: noRest };
  assert.deepEqual(recapNiyyah(n(), input, '2026-12-04'), { day: 4, text: n().text, line: 'You came back to 1 prayer.' });
  assert.equal(recapNiyyah(n(), input, '2026-11-27'), null);
  assert.equal(recapNiyyah(n(), input, '2027-01-08'), null);
});

// ─── The thirty day picture must stay true to the real garden ────────────────

const source = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const number = (text: string, name: string) => Number(new RegExp(`const ${name} = (\\d+)`).exec(text)![1]);
const costs = (name: string): ((i: number) => number) => {
  const body = new RegExp(`const ${name} = \\(tileIndex: number\\): number => \\{([\\s\\S]*?)\\n\\};`).exec(source('../hooks/useGardenState.ts').replace(/\r/g, ''))![1];
  return new Function('tileIndex', body) as (i: number) => number;
};

test('the XP that turns a new garden green matches the garden’s own costs', () => {
  const start = costs('tileCostToRecover'), end = costs('tileCostToComplete');
  let xp = 0;
  for (let i = 0; i < 7 * 7 - 5; i++) xp += start(i) + end(i);
  assert.equal(GREEN_XP, xp);
  assert.equal(GROWN_XP, FLOURISH_XP);
});

test('XP is earned at the app’s own rate', () => {
  const app = source('../App.tsx');
  assert.equal(number(app, 'XP_ON_TIME'), 5);
  assert.equal(number(app, 'JUMMAH_XP_BONUS'), 3);
  // Saturday to Thursday at 25 a day, Friday at 40.
  assert.deepEqual(xpAhead(day('2026-12-25'), 7), [25, 50, 75, 100, 125, 150, 190]);
});

test('the dates fall in order inside the thirty days, whatever day someone starts', () => {
  for (let i = 0; i < 7; i++) {
    const today = day('2026-12-24') + i;
    const d = daysAhead(today);
    assert.ok(today < d.green && d.green < d.grown && d.grown < d.last, JSON.stringify(d));
    assert.equal(d.last - today, 29);
  }
});

test('no tree in the picture stands where a dead one does', () => {
  const corner = (DEAD_TREE_GRID - 7) / 2;
  for (const at of Object.keys(AHEAD_TREES)) {
    const [r, c] = at.split(',').map(Number);
    assert.equal(deadTreeStands(r + corner, c + corner, []), false, at);
  }
});

test('the trees in the picture can be bought with coins earned in time to grow', () => {
  const app = source('../App.tsx'), shop = source('../components/ShopModal.tsx').replace(/\r/g, '');
  const price = (id: string) => {
    const entry = shop.slice(shop.indexOf(`id: '${id}'`), shop.indexOf(`id: '${id}'`) + 700).split('\n  },')[0];
    assert.doesNotMatch(entry, /premiumOnly: true/, id);
    return Number(/price: (\d+)/.exec(entry)![1]);
  };
  const total = Object.values(AHEAD_TREES).reduce((t, id) => t + price(id), 0);
  const perDay = 5 * number(app, 'COINS_PER_PRAYER') + number(app, 'COINS_ALL_FIVE_BONUS');
  const xp = xpAhead(day('2026-12-24'));
  // Late enough to have the coins, early enough that the last one bought is full grown by day 29.
  const lastBuy = xp.findIndex((_, i) => (i + 1) * perDay + (i >= 6 ? 5 * number(app, 'COINS_7DAY_MILESTONE') : 0) >= total);
  assert.ok(lastBuy >= 0 && xp[28] - xp[lastBuy] >= GROWN_XP, `${total} coins by day ${lastBuy + 1}`);
});
