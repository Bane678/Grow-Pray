// ─── The little grove on the Settings page ───────────────────────────────────
//
// Pure numbers only: where each tree stands, where each leaf falls, and how both
// move through one ten-second loop. SettingsTrees.tsx draws it.
//
// Everything is a function of a single 0..1 clock, sampled into keyframes once.
// That means one native loop drives the whole scene, whatever is added to it,
// and the loop is seamless because every function here has a period that divides
// LOOP_SECONDS.

export const LOOP_SECONDS = 10;

/** Keyframes per loop. A leaf's `start` must land exactly on one (see leafTracks). */
export const STEPS = 100;

/** Drawing box, in points. Its right edge is the right edge of the page content. */
export const BOX_WIDTH = 226;
export const BOX_HEIGHT = 100;

/** The line the trees and settled leaves stand on. */
export const GROUND = 97.5;
/** Leaves settle between these, so none crosses the word "Settings" to the left. */
const LEAF_MIN_X = 17;
const LEAF_MAX_X = 215;
const FADE_SECONDS = 0.9;
const LEAF_OPACITY = 0.95;

export type TreeArt = 'Tree_Maple' | 'Tree_Cherry' | 'Tree_Golden';
export type LeafArt =
  | 'Leaf_Maple_A1' | 'Leaf_Maple_A2' | 'Leaf_Maple_B1' | 'Leaf_Maple_B2'
  | 'Leaf_Cherry_A1' | 'Leaf_Cherry_A2' | 'Leaf_Cherry_B1' | 'Leaf_Cherry_B2'
  | 'Leaf_Golden_A1' | 'Leaf_Golden_B1' | 'Leaf_Golden_B2';

export interface TreeSpec {
  art: TreeArt;
  /** Centre of the trunk. */
  x: number;
  width: number;
  height: number;
  /** Offset into the sway, 0..1, so the trees do not move as one. */
  phase: number;
}

export interface LeafSpec {
  art: LeafArt;
  /** Second of the loop at which it lets go of the tree. */
  start: number;
  x: number;
  y: number;
  /** How far it is carried sideways. Negative is left, the way the breeze blows. */
  drift: number;
  /** Seconds spent falling, then lying on the row before it fades. */
  fall: number;
  rest: number;
  wobble: number;
  phase: number;
  /** Degrees turned on the way down. */
  spin: number;
  size: number;
}

export const TREES: readonly TreeSpec[] = [
  { art: 'Tree_Maple', x: 63, width: 67, height: 78, phase: 0.35 },
  { art: 'Tree_Cherry', x: 122, width: 63, height: 68, phase: 0 },
  { art: 'Tree_Golden', x: 178, width: 72, height: 80, phase: 0.7 },
];

export const LEAVES: readonly LeafSpec[] = [
  // Still air: one here, one there.
  { art: 'Leaf_Maple_A2', start: 0.7, x: 65.7, y: 38.7, drift: -9.5, fall: 3.59, rest: 0.86, wobble: 5.7, phase: 3.21, spin: -293, size: 8.6 },
  { art: 'Leaf_Maple_A1', start: 2.3, x: 71.8, y: 62.2, drift: 13.2, fall: 3.65, rest: 0.97, wobble: 7.5, phase: 0.99, spin: -183, size: 8.3 },
  { art: 'Leaf_Maple_B1', start: 6.1, x: 61.4, y: 51.6, drift: 7.1, fall: 3.64, rest: 1.02, wobble: 7.0, phase: 4.16, spin: 262, size: 9.5 },
  { art: 'Leaf_Maple_A1', start: 7.9, x: 53.4, y: 61.4, drift: 3.7, fall: 3.85, rest: 0.84, wobble: 6.5, phase: 6.02, spin: -333, size: 10.0 },
  { art: 'Leaf_Maple_A1', start: 9.5, x: 72.5, y: 52.1, drift: -5.1, fall: 3.67, rest: 0.87, wobble: 6.3, phase: 1.95, spin: 183, size: 8.4 },
  { art: 'Leaf_Cherry_B2', start: 0, x: 134.6, y: 63.7, drift: -5.4, fall: 3.19, rest: 0.80, wobble: 7.9, phase: 0.82, spin: -296, size: 9.1 },
  { art: 'Leaf_Cherry_A1', start: 5.7, x: 142.2, y: 54.1, drift: 13.9, fall: 3.19, rest: 0.81, wobble: 9.0, phase: 3.78, spin: -284, size: 7.9 },
  { art: 'Leaf_Cherry_B1', start: 7.2, x: 136.0, y: 58.9, drift: -26.7, fall: 3.64, rest: 0.93, wobble: 5.1, phase: 2.32, spin: -292, size: 8.8 },
  { art: 'Leaf_Cherry_A2', start: 8.7, x: 139.3, y: 48.9, drift: -19.0, fall: 3.74, rest: 0.88, wobble: 8.8, phase: 1.23, spin: 351, size: 7.1 },
  { art: 'Leaf_Golden_A1', start: 1.3, x: 166.0, y: 42.2, drift: -12.8, fall: 3.90, rest: 1.26, wobble: 7.0, phase: 3.27, spin: -347, size: 8.0 },
  { art: 'Leaf_Golden_B1', start: 5.9, x: 157.1, y: 56.6, drift: 10.3, fall: 3.07, rest: 0.90, wobble: 6.6, phase: 1.56, spin: 188, size: 7.2 },
  { art: 'Leaf_Golden_A1', start: 7.7, x: 169.7, y: 42.4, drift: -7.0, fall: 3.59, rest: 0.85, wobble: 8.7, phase: 2.98, spin: 244, size: 8.3 },
  { art: 'Leaf_Golden_B2', start: 8.9, x: 168.7, y: 58.7, drift: -26.8, fall: 3.37, rest: 1.13, wobble: 5.2, phase: 5.88, spin: -313, size: 7.2 },
  // The breeze: a handful together, carried left.
  { art: 'Leaf_Golden_A1', start: 3.2, x: 157.3, y: 39.0, drift: -6.7, fall: 3.25, rest: 0.88, wobble: 5.1, phase: 4.16, spin: -248, size: 7.2 },
  { art: 'Leaf_Golden_B1', start: 3.5, x: 166.1, y: 51.0, drift: -56.3, fall: 3.44, rest: 0.96, wobble: 6.8, phase: 2.91, spin: -277, size: 8.0 },
  { art: 'Leaf_Cherry_A2', start: 3.5, x: 130.4, y: 56.3, drift: -59.7, fall: 2.91, rest: 1.11, wobble: 5.0, phase: 1.89, spin: -302, size: 8.4 },
  { art: 'Leaf_Cherry_A2', start: 3.8, x: 138.6, y: 60.2, drift: -32.1, fall: 3.08, rest: 0.89, wobble: 8.2, phase: 5.74, spin: 338, size: 7.4 },
  { art: 'Leaf_Cherry_B2', start: 4.0, x: 115.7, y: 47.1, drift: -55.0, fall: 3.63, rest: 1.15, wobble: 8.3, phase: 0.71, spin: -265, size: 8.3 },
  { art: 'Leaf_Maple_B2', start: 3.8, x: 54.6, y: 41.0, drift: -1.2, fall: 2.95, rest: 1.19, wobble: 5.1, phase: 5.48, spin: 187, size: 9.4 },
  { art: 'Leaf_Maple_B1', start: 4.1, x: 69.4, y: 52.5, drift: -40.0, fall: 3.14, rest: 1.26, wobble: 8.1, phase: 5.00, spin: -357, size: 9.3 },
  { art: 'Leaf_Maple_A1', start: 4.4, x: 76.9, y: 37.8, drift: -11.1, fall: 3.35, rest: 1.04, wobble: 5.7, phase: 0.07, spin: -265, size: 8.5 },
];

const TAU = Math.PI * 2;

/** Where the clock stands at each keyframe, 0 to 1. */
export const KEYFRAMES: number[] = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);

/** Strength of the once-a-loop breeze at a tree, 0..1. It reaches the right-hand tree first. */
function breeze(seconds: number, x: number): number {
  const arrives = 3 + ((BOX_WIDTH - x) / BOX_WIDTH) * 0.95;
  const half = LOOP_SECONDS / 2;
  const away = ((((seconds - arrives + half) % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS) - half;
  return Math.exp(-((away / 0.95) ** 2));
}

/** A tree's lean in degrees at every keyframe. */
export function swayTrack(tree: TreeSpec): number[] {
  return KEYFRAMES.map((k) => {
    const t = k * LOOP_SECONDS;
    return (
      1.5 * Math.sin(TAU * (t / 5 + tree.phase)) +
      0.5 * Math.sin(TAU * (t / 2.5 + tree.phase * 1.7)) -
      3.4 * breeze(t, tree.x) * (0.8 + 0.2 * Math.sin(TAU * t * 1.2))
    );
  });
}

export interface LeafTracks {
  x: number[];
  y: number[];
  rotate: number[];
  scaleX: number[];
  opacity: number[];
}

/** One leaf's whole loop: let go, tumble down, lie on the row, fade, wait. */
export function leafTracks(leaf: LeafSpec): LeafTracks {
  const tracks: LeafTracks = { x: [], y: [], rotate: [], scaleX: [], opacity: [] };
  // Counted in whole keyframes. The leaf jumps from the row back to its branch
  // in the single step before `start`, and it is invisible at both ends of that
  // step only because `start` falls exactly on a keyframe.
  const startStep = Math.round((leaf.start / LOOP_SECONDS) * STEPS);
  for (let i = 0; i <= STEPS; i++) {
    const age = (((i - startStep + STEPS) % STEPS) * LOOP_SECONDS) / STEPS;
    const p = Math.min(age / leaf.fall, 1);
    const eased = p * p * (3 - 2 * p) * 0.35 + p * 0.65;
    const x =
      leaf.x +
      leaf.drift * Math.sin((p * Math.PI) / 2) +
      leaf.wobble * Math.sin(p * 7 + leaf.phase) * p;
    const settled = leaf.fall + leaf.rest;
    const fadeIn = Math.min(1, age / 0.35);
    const fadeOut = age <= settled ? 1 : Math.max(0, 1 - (age - settled) / FADE_SECONDS);
    tracks.x.push(Math.max(LEAF_MIN_X, Math.min(LEAF_MAX_X, x)));
    tracks.y.push(leaf.y + (GROUND - 3 - leaf.y) * eased);
    tracks.rotate.push(leaf.phase * 57 + leaf.spin * p);
    tracks.scaleX.push(0.45 + 0.55 * Math.abs(Math.cos(p * 6 + leaf.phase)));
    tracks.opacity.push(LEAF_OPACITY * fadeIn * fadeOut);
  }
  return tracks;
}
