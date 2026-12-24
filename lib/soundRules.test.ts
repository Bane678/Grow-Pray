import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST_TAP_MS, SKIP_TAP_MS, beadVolume, loopFade, mayPlay } from './soundRules.ts';

test('a tasbih bead is full at an easy pace and softer when tapped fast', () => {
  assert.equal(beadVolume(Infinity), 1);
  assert.equal(beadVolume(FAST_TAP_MS), 1);
  assert.ok(beadVolume(150) < 0.9 && beadVolume(150) >= 0.4);
  assert.ok(beadVolume(100) < beadVolume(200));
  assert.equal(beadVolume(SKIP_TAP_MS - 1), 0);
});

test('the same sound is not stacked on itself', () => {
  assert.equal(mayPlay(undefined, 1000, 800), true);
  assert.equal(mayPlay(1000, 1300, 800), false);
  assert.equal(mayPlay(1000, 1800, 800), true);
  // The phone's clock was put back: do not go silent until it catches up.
  assert.equal(mayPlay(9000, 1000, 800), true);
});

test('the garden recording fades in and out at its ends', () => {
  assert.equal(loopFade(0, 44000, 3000), 0);
  assert.equal(loopFade(1500, 44000, 3000), 0.5);
  assert.equal(loopFade(20000, 44000, 3000), 1);
  assert.equal(loopFade(42500, 44000, 3000), 0.5);
  assert.equal(loopFade(45000, 44000, 3000), 0);
});
