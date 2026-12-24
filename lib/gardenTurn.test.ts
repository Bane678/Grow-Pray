import test from 'node:test';
import assert from 'node:assert/strict';
import { DEAD_ZONE, GAIN, normalAngle, panAfterTurn, restingAngle, spinOn, turnFor, turnPoint, twistFor } from './gardenTurn.ts';

const K = 720 / 1456;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const same = (a: { x: number; y: number }, b: { x: number; y: number }) => { near(a.x, b.x); near(a.y, b.y); };

test('a quarter turn moves each corner of the garden onto the next', () => {
  same(turnPoint({ x: 0, y: -K }, Math.PI / 2, K), { x: 1, y: 0 });
  same(turnPoint({ x: 1, y: 0 }, Math.PI / 2, K), { x: 0, y: K });
  same(turnPoint({ x: 0, y: K }, Math.PI / 2, K), { x: -1, y: 0 });
});

test('turning and turning back leaves everything where it was', () => {
  const p = { x: 34, y: -12 };
  same(turnPoint(turnPoint(p, 1.1, K), -1.1, K), p);
  same(turnPoint(turnPoint(p, 0.4, K), 0.7, K), turnPoint(p, 1.1, K));
});

test('zooming with slightly crooked fingers does not turn the garden', () => {
  assert.equal(turnFor(0.1), 0);
  assert.equal(turnFor(-DEAD_ZONE), 0);
  near(turnFor(0.5), (0.5 - DEAD_ZONE) * GAIN);
  for (const t of [-1.2, -0.01, 0, 0.02, 0.9]) near(turnFor(twistFor(t)), t);
});

test('it settles square-on when let go nearly there, and stays put otherwise', () => {
  near(restingAngle(Math.PI / 2 + 0.2), Math.PI / 2);
  near(restingAngle(-0.15), 0);
  assert.equal(restingAngle(0.7), 0.7);
});

test('angles stay between -180 and 180 degrees', () => {
  near(normalAngle(3 * Math.PI), Math.PI);
  near(normalAngle(-0.3), -0.3);
  near(normalAngle(5), 5 - 2 * Math.PI);
});

test('the spot in the middle of the screen stays there through a turn', () => {
  const pivot = { x: 80, y: 40 };
  const scale = 1.7;
  const pan = { x: -scale * pivot.x, y: -scale * pivot.y };
  const move = panAfterTurn(pivot, 0.9, scale, K);
  const at = turnPoint(pivot, 0.9, K);
  same({ x: pan.x + move.x + scale * at.x, y: pan.y + move.y + scale * at.y }, { x: 0, y: 0 });
});

test('a flick carries the turn on a little, and only the way it was going', () => {
  assert.ok(spinOn(0.5, 2) > 0.8);
  assert.ok(spinOn(-0.5, -2) < -0.8);
  near(spinOn(0.5, 50), 1.25);
  assert.equal(spinOn(0.5, -3), 0.5);
  assert.equal(spinOn(0.5, 0.1), 0.5);
  assert.equal(spinOn(0.5, undefined), 0.5);
  assert.equal(spinOn(0.5, NaN), 0.5);
});
