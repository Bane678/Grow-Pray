// Turning the garden with two fingers.
//
// The garden is a flat square of ground seen from above at a slant, so a circle
// on it looks like an ellipse. To turn it, the picture is stretched back to the
// true square, turned, and squashed again. That makes the ground turn like a
// plate on a table, at any angle, while the trees are turned back upright.

export interface Point { x: number; y: number }

/** Where a spot on the ground ends up, measured from the point it turns about. */
export function turnPoint(p: Point, angle: number, squash: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const y = p.y / squash;
  return { x: p.x * c - y * s, y: (p.x * s + y * c) * squash };
}

/** Fingers always twist a little while zooming. Less than this turns nothing. */
export const DEAD_ZONE = 0.14; // about 8 degrees
/** The garden turns this much further than the fingers do, so half a turn is one comfortable twist. */
export const GAIN = 1.65;
/** Let go this close to a square-on view and it settles into it. */
const SETTLE_WITHIN = 0.21; // about 12 degrees
const QUARTER = Math.PI / 2;

/** How far the garden turns for a twist of the fingers. */
export function turnFor(twist: number): number {
  if (Math.abs(twist) <= DEAD_ZONE) return 0;
  return (twist - Math.sign(twist) * DEAD_ZONE) * GAIN;
}

/** The twist that turns the garden this far. The other way round from turnFor. */
export function twistFor(turn: number): number {
  return turn === 0 ? 0 : turn / GAIN + Math.sign(turn) * DEAD_ZONE;
}

/** Where a turn ends up if it is let go while still moving. `velocity` is the fingers' twist a second. */
export function spinOn(turn: number, velocity = 0): number {
  if (!Number.isFinite(velocity)) return turn;
  const on = velocity * GAIN * 0.13;
  // Never back the other way, and never more than about 40 degrees.
  return Math.sign(on) === Math.sign(turn) && Math.abs(on) > 0.05 ? turn + Math.sign(on) * Math.min(0.75, Math.abs(on)) : turn;
}

/** The same direction, as an angle between -180 and 180 degrees. */
export function normalAngle(angle: number): number {
  const full = Math.PI * 2;
  const a = ((angle % full) + full) % full;
  return a > Math.PI ? a - full : a;
}

/** Where the garden comes to rest: square-on if it was let go nearly there. */
export function restingAngle(angle: number): number {
  const square = Math.round(angle / QUARTER) * QUARTER;
  return Math.abs(angle - square) <= SETTLE_WITHIN ? square : angle;
}

/**
 * The garden turns about the middle of the screen, but is stored as a turn about
 * its own middle. This is how far it must be moved for the two to match.
 * `pivot` is the middle of the screen in the garden's own measurements.
 */
export function panAfterTurn(pivot: Point, turn: number, scale: number, squash: number): Point {
  const to = turnPoint(pivot, turn, squash);
  return { x: scale * (pivot.x - to.x), y: scale * (pivot.y - to.y) };
}
