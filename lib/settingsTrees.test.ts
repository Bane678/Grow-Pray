import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOX_WIDTH, KEYFRAMES, LEAVES, LOOP_SECONDS, STEPS, TREES, leafTracks, swayTrack } from './settingsTrees.ts';

const close = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test('the clock runs from 0 to 1 and never steps back', () => {
  assert.equal(KEYFRAMES[0], 0);
  assert.equal(KEYFRAMES[STEPS], 1);
  for (let i = 1; i <= STEPS; i++) assert.ok(KEYFRAMES[i] > KEYFRAMES[i - 1]);
});

test('the loop has no seam: the last keyframe matches the first', () => {
  for (const tree of TREES) {
    const sway = swayTrack(tree);
    assert.equal(sway.length, STEPS + 1);
    close(sway[0], sway[STEPS], tree.art);
  }
  for (const leaf of LEAVES) {
    for (const [name, track] of Object.entries(leafTracks(leaf))) {
      assert.equal(track.length, STEPS + 1);
      close(track[0], track[STEPS], `${leaf.art}@${leaf.start} ${name}`);
    }
  }
});

test('a leaf is invisible whenever it jumps back up to its branch', () => {
  for (const leaf of LEAVES) {
    const t = leafTracks(leaf);
    for (let i = 1; i <= STEPS; i++) {
      if (t.y[i] < t.y[i - 1] - 0.001) {
        assert.equal(t.opacity[i], 0, `${leaf.art}@${leaf.start} visible after the jump`);
        assert.equal(t.opacity[i - 1], 0, `${leaf.art}@${leaf.start} visible before the jump`);
      }
    }
  }
});

test('every leaf falls, settles and fades well inside one loop', () => {
  for (const leaf of LEAVES) {
    assert.ok(leaf.fall + leaf.rest + 0.9 < LOOP_SECONDS);
    close((leaf.start * STEPS) / LOOP_SECONDS, Math.round((leaf.start * STEPS) / LOOP_SECONDS), 'start is on a keyframe');
    assert.ok(Math.max(...leafTracks(leaf).opacity) > 0.9);
  }
});

test('leaves stay inside the box, clear of the page title', () => {
  for (const leaf of LEAVES) {
    for (const x of leafTracks(leaf).x) {
      assert.ok(x - leaf.size / 2 > 0 && x + leaf.size / 2 < BOX_WIDTH, `${leaf.art}@${leaf.start} at ${x}`);
    }
  }
});

test('all three trees drop their own leaves, and the sway stays gentle', () => {
  for (const kind of ['Maple', 'Cherry', 'Golden']) {
    assert.ok(LEAVES.filter((l) => l.art.startsWith(`Leaf_${kind}`)).length >= 4, kind);
  }
  for (const tree of TREES) assert.ok(Math.max(...swayTrack(tree).map(Math.abs)) < 6);
});
