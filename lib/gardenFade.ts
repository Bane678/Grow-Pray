// How a garden fades while no prayer is marked, and is earned back.
//
// Nothing changes for the first day after a prayer. Then the outermost ring of
// grass turns patchy, two days later it is bare and the next ring in turns
// patchy, and so on. Trees go with their ground: decaying on a patchy ring,
// decayed on a bare one. The five tiles in the middle never fade.
//
// Every prayer marked undoes one day of fading, and nothing more fades for a
// day after it, so even one prayer a day brings a garden back.

export const GRACE_DAYS = 1;
export const DAYS_PER_RING = 2;

/** Days of fading: what earlier prayers have not undone yet, and what the days since the last one added. */
export const fadedDays = (carried: number, quietDays: number): number => Math.max(0, carried) + Math.max(0, quietDays - GRACE_DAYS);

/** How far that has got: 0 is not at all, 1 is one ring patchy, 2 is one bare and the next patchy. */
export const fadeStep = (faded: number): number => (faded > 0 ? 1 + Math.floor(faded / DAYS_PER_RING) : 0);

/**
 * What is left after one prayer. Fading stops once every ring is bare, so time
 * past that is not held against anyone: a free garden never takes more than six
 * prayers to bring back.
 */
export const afterPrayer = (faded: number, edge: number): number => Math.max(0, Math.min(faded, edge * DAYS_PER_RING) - 1);

/** A ring, counted inwards from the edge that is 0. */
export function ringFade(fromEdge: number, step: number): 'none' | 'patchy' | 'bare' {
  if (fromEdge < 0 || step === 0) return 'none';
  return fromEdge < step - 1 ? 'bare' : fromEdge === step - 1 ? 'patchy' : 'none';
}

/**
 * The ring fading starts from: the outermost one with anything growing, or the
 * edge of the garden if XP has gone further than the garden has. Otherwise the
 * first rings to fade would be ones nobody can see.
 */
export const fadeEdge = (ringReached: number, gridSize: number): number => Math.min(ringReached, Math.floor(gridSize / 2));

interface Clock { lastXPGainTimestamp: number; clockKept?: boolean; fadeCarried?: number }

/**
 * The clock as a garden is loaded. Before 1.0.1 it was wound back to zero by
 * every launch, so what those gardens hold is when the app was last opened, not
 * when a prayer was last marked. They start afresh, and nobody opens the update
 * to a garden that faded while they were away.
 */
export function loadClock<T extends Clock>(saved: T, now: number): T {
  if (saved.clockKept && saved.lastXPGainTimestamp > 0 && saved.lastXPGainTimestamp <= now) return saved;
  return { ...saved, lastXPGainTimestamp: now, clockKept: true, fadeCarried: 0 };
}
