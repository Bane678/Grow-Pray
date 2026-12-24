// The small decisions behind the app's sounds, kept apart so they can be tested.

/** Taps closer together than this get a softer bead, so fast tasbih never clatters. */
export const FAST_TAP_MS = 300;
/** Closer than this and the bead stays silent. The tap itself is always counted. */
export const SKIP_TAP_MS = 55;

/** How loud a tasbih bead is, from the time since the last one that sounded. */
export function beadVolume(sinceLastMs: number): number {
  if (sinceLastMs < SKIP_TAP_MS) return 0;
  if (sinceLastMs >= FAST_TAP_MS) return 1;
  const k = (sinceLastMs - SKIP_TAP_MS) / (FAST_TAP_MS - SKIP_TAP_MS);
  return 0.4 + 0.5 * k;
}

/** Whether to let a sound through, so one prayer that grows ten trees groans once. */
export function mayPlay(last: number | undefined, now: number, quietMs: number): boolean {
  return last === undefined || now - last >= quietMs || now < last;
}

/** A garden recording's loudness at `ms`, fading at both ends so its loop has no seam. */
export function loopFade(ms: number, lengthMs: number, fadeMs: number): number {
  const edge = Math.min(ms, lengthMs - ms);
  return Math.max(0, Math.min(1, edge / fadeMs));
}
