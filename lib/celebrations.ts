// ─── Celebrations: when each reward screen is due, and what it says ───────────
//
// Pure logic only, so it can be tested without a phone. The screens themselves
// live in components/Celebrations.tsx; App.tsx decides when to call these.
//
// Days are 'YYYY-MM-DD' keys (the prayer day, as prayerHistory stores it) or
// day numbers counted the same way as dayNumberFromDate in prayerRecord.ts.

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// ─── Streak milestones ──────────────────────────────────────────────────────

/** The per-prayer streaks that earn bonus coins, and what each is worth. */
export const STREAK_MILESTONES = [
  { days: 7, coins: 50, span: 'for a week' },
  { days: 30, coins: 200, span: 'for a month' },
  { days: 100, coins: 500, span: 'for 100 days' },
] as const;

export function streakMilestone(streak: number) {
  return STREAK_MILESTONES.find(m => m.days === streak) ?? null;
}

// ─── The perfect-day bonus ──────────────────────────────────────────────────

/** Perfect days in a row needed for each XP bonus, highest first. */
export const BONUS_TIERS = [
  { minDays: 60, multiplier: 2.0 },
  { minDays: 30, multiplier: 1.75 },
  { minDays: 14, multiplier: 1.5 },
  { minDays: 7, multiplier: 1.25 },
  { minDays: 0, multiplier: 1.0 },
] as const;

/** The bonus a run of perfect days has just reached, or null if it reached none. */
export function bonusReached(previousDays: number, newDays: number) {
  if (!(newDays > previousDays)) return null;
  const tier = BONUS_TIERS.find(t => t.minDays > 0 && previousDays < t.minDays && newDays >= t.minDays);
  return tier ? { days: tier.minDays, multiplier: tier.multiplier } : null;
}

/** How far the run is from the next bonus, or null at the top. */
export function nextBonus(days: number) {
  const ahead = [...BONUS_TIERS].reverse().find(t => t.minDays > days);
  return ahead ? { daysNeeded: ahead.minDays - days, multiplier: ahead.multiplier, atDays: ahead.minDays } : null;
}

/** 1.25 -> '1.25x', 2 -> '2x'. */
export function formatMultiplier(m: number): string {
  return `${Number(m.toFixed(2))}x`;
}

// ─── Trees reaching their last stage ───────────────────────────────────────

/** XP since planting at which a tree flourishes. Mirrors TREE_STAGES in GardenScene. */
export const FLOURISH_XP = 175;

/**
 * Trees that flourished between two XP totals, as [tile key, tree type].
 * Only a rise counts, so loading saved XP or a debug change down never fires.
 */
export function newlyFlourished(
  planted: Record<string, { type: string; plantedAtXP: number }>,
  previousXp: number,
  newXp: number,
): [string, string][] {
  if (!(newXp > previousXp)) return [];
  return Object.entries(planted)
    .filter(([, t]) => previousXp - t.plantedAtXP < FLOURISH_XP && newXp - t.plantedAtXP >= FLOURISH_XP)
    .map(([key, t]) => [key, t.type]);
}

// ─── Day keys ───────────────────────────────────────────────────────────────

export function dayNumberOfKey(key: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000);
}

export function keyOfDayNumber(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday, for a day number. */
function weekday(day: number): number {
  return new Date(day * 86_400_000).getUTCDay();
}

// ─── Streak freezes ────────────────────────────────────────────────────────

/**
 * Which prayers a freeze covered, by day, for the weekly recap.
 * `missedDay` is the day the missed prayers belong to. When whole days went by
 * unlogged after it, those days were covered in full too.
 */
export function freezeCoverage(missedDay: number, today: number, missed: readonly string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (missed.length) out[keyOfDayNumber(missedDay)] = [...missed];
  for (let d = missedDay + 1; d < today; d++) out[keyOfDayNumber(d)] = [...PRAYERS];
  return out;
}

/** Older entries than this are dropped from the freeze log. */
export const FREEZE_LOG_DAYS = 70;

export function mergeFreezeLog(
  log: Record<string, string[]>,
  added: Record<string, string[]>,
  today: number,
): Record<string, string[]> {
  const merged: Record<string, string[]> = {};
  for (const [k, v] of Object.entries({ ...log, ...added })) {
    const d = dayNumberOfKey(k);
    if (d !== null && today - d <= FREEZE_LOG_DAYS) merged[k] = v;
  }
  return merged;
}

// ─── The weekly recap ──────────────────────────────────────────────────────
//
// A week runs Saturday to Friday, so it closes on Jumu'ah and the recap is
// waiting on Saturday.

export type DayMark = 'prayed' | 'madeUp' | 'freeze' | 'rest' | 'missed' | 'none';

export interface RecapInput {
  /** Prayers logged on time, by day key. */
  history: Record<string, string[]>;
  /** The timing log: 'madeUp' marks a prayer logged after its window. */
  timing: Record<string, Record<string, string>>;
  /** Prayers a streak freeze covered, by day key. */
  freezes: Record<string, string[]>;
  /** True for a day inside a rest period. */
  isRestDay: (day: number) => boolean;
}

export interface WeekRecap {
  startKey: string;
  endKey: string;
  /** Seven days, Saturday first. */
  days: { key: string; letter: string; marks: Record<string, DayMark> }[];
  prayed: number;
  /** Prayers that could have been prayed: rest days and days before the user began are left out. */
  possible: number;
  perfectDays: number;
  /** The prayer prayed on the most days, and whether it beat every earlier week. */
  best: { prayer: string; count: number; outOf: number; bestYet: boolean } | null;
}

const LETTERS = ['S', 'S', 'M', 'T', 'W', 'T', 'F']; // Saturday first

/** The first day the user logged anything, or null for a new user. */
export function firstDay(input: Pick<RecapInput, 'history' | 'timing'>): number | null {
  let first: number | null = null;
  for (const [k, v] of [...Object.entries(input.history), ...Object.entries(input.timing)]) {
    const has = Array.isArray(v) ? v.length > 0 : Object.keys(v ?? {}).length > 0;
    const d = dayNumberOfKey(k);
    if (has && d !== null && (first === null || d < first)) first = d;
  }
  return first;
}

/** The Saturday that starts the week holding `day`. */
export function weekStart(day: number): number {
  return day - ((weekday(day) + 1) % 7);
}

export function buildWeekRecap(input: RecapInput, start: number): WeekRecap {
  const begun = firstDay(input);
  const days = [];
  let prayed = 0, possible = 0, perfectDays = 0;
  const perPrayer: Record<string, { count: number; outOf: number }> = {};
  for (const p of PRAYERS) perPrayer[p] = { count: 0, outOf: 0 };
  for (let i = 0; i < 7; i++) {
    const d = start + i, key = keyOfDayNumber(d);
    const done = new Set(input.history[key] ?? []);
    const timing = input.timing[key] ?? {};
    const frozen = new Set(input.freezes[key] ?? []);
    const rest = input.isRestDay(d);
    const counted = !rest && begun !== null && d >= begun;
    const marks: Record<string, DayMark> = {};
    for (const p of PRAYERS) {
      const mark: DayMark = done.has(p) ? 'prayed'
        : timing[p] === 'madeUp' ? 'madeUp'
        : rest ? 'rest'
        : frozen.has(p) ? 'freeze'
        : counted ? 'missed' : 'none';
      marks[p] = mark;
      if (counted || mark === 'prayed') {
        possible++;
        perPrayer[p].outOf++;
      }
      if (mark === 'prayed') { prayed++; perPrayer[p].count++; }
    }
    if (PRAYERS.every(p => marks[p] === 'prayed')) perfectDays++;
    days.push({ key, letter: LETTERS[i], marks });
  }
  let best: WeekRecap['best'] = null;
  for (const p of PRAYERS) {
    const c = perPrayer[p];
    if (c.count > 0 && (!best || c.count > best.count)) best = { prayer: p, count: c.count, outOf: c.outOf, bestYet: false };
  }
  if (best && begun !== null && begun < start) {
    // Beat every full week before this one, back to when the user began.
    let earlier = 0;
    let weeks = 0;
    for (let s = start - 7; s + 6 >= begun; s -= 7) {
      let n = 0;
      for (let i = 0; i < 7; i++) if ((input.history[keyOfDayNumber(s + i)] ?? []).includes(best.prayer)) n++;
      earlier = Math.max(earlier, n);
      weeks++;
    }
    best.bestYet = weeks > 0 && best.count > earlier;
  }
  return { startKey: keyOfDayNumber(start), endKey: keyOfDayNumber(start + 6), days, prayed, possible, perfectDays, best };
}

/**
 * The recap to show today, if one is due: last week's, once, in the week after
 * it ended, and only when there was enough of it to be worth showing.
 */
export function recapDue(input: RecapInput, today: number, lastShownEndKey: string | null): WeekRecap | null {
  const start = weekStart(today) - 7;
  const endKey = keyOfDayNumber(start + 6);
  if (lastShownEndKey === endKey) return null;
  const recap = buildWeekRecap(input, start);
  // Three days of it in use at least, and something prayed.
  const counted = recap.days.filter(d => PRAYERS.some(p => d.marks[p] !== 'none' && d.marks[p] !== 'rest')).length;
  if (counted < 3 || recap.prayed === 0) return null;
  return recap;
}

/** Headline for a recap. Never a telling-off: a quiet week is still a week. */
export function recapTitle(r: WeekRecap): string {
  if (r.possible === 0) return 'Your week';
  const share = r.prayed / r.possible;
  if (share >= 1) return 'A perfect week';
  if (share >= 0.8) return 'A strong week';
  if (share >= 0.5) return 'A good week';
  return 'Every prayer counts';
}

export function recapBestLine(r: WeekRecap): string | null {
  const b = r.best;
  if (!b) return null;
  const first = b.count === b.outOf && b.outOf >= 3 ? `${b.prayer} every day.` : `${b.prayer} on ${b.count} days.`;
  return b.bestYet ? `${first} Your best week for ${b.prayer} yet.` : `${first} Your most regular prayer.`;
}

// ─── Welcome back ───────────────────────────────────────────────────────────

/**
 * The last day something was logged, when today follows at least one whole
 * day with nothing logged (rest days aside). Null otherwise, and for a new user.
 * Shown once per absence: App.tsx stores the day it was shown for.
 */
export function welcomeBackDue(
  input: Pick<RecapInput, 'history' | 'timing' | 'isRestDay'>,
  today: number,
  shownForKey: string | null,
): string | null {
  let last: number | null = null;
  for (const [k, v] of [...Object.entries(input.history), ...Object.entries(input.timing)]) {
    const has = Array.isArray(v) ? v.length > 0 : Object.keys(v ?? {}).length > 0;
    const d = dayNumberOfKey(k);
    if (has && d !== null && d < today && (last === null || d > last)) last = d;
  }
  if (last === null || today - last < 2) return null;
  let awayDays = 0;
  for (let d = last + 1; d < today; d++) if (!input.isRestDay(d)) awayDays++;
  if (awayDays === 0) return null;
  const key = keyOfDayNumber(last);
  return key === shownForKey ? null : key;
}

// ─── Streak saved ──────────────────────────────────────────────────────────

export function freezeSavedLine(missed: readonly string[], wholeDays: number): string {
  if (wholeDays > 0) return 'You were away, so a streak freeze kept your streaks going.';
  const list = missed.length === 1 ? missed[0]
    : missed.length === 2 ? `${missed[0]} and ${missed[1]}`
    : `${missed.length} prayers`;
  return `You missed ${list} yesterday, so a streak freeze kept your streaks going.`;
}

// ─── The order screens are shown in ────────────────────────────────────────

export type CelebrationKind = 'freezeSaved' | 'welcomeBack' | 'weekRecap' | 'streak' | 'perfectDay' | 'bonus' | 'flourished';

const ORDER: CelebrationKind[] = ['freezeSaved', 'welcomeBack', 'weekRecap', 'streak', 'perfectDay', 'bonus', 'flourished'];

/**
 * Adds to the queue in a fixed order, one of each kind at most (the newest
 * wins). A bonus going up already says the run of perfect days grew, so it
 * stands in for that day's perfect-day screen.
 */
export function enqueue<T extends { kind: CelebrationKind }>(queue: T[], item: T): T[] {
  let next = queue.filter(q => q.kind !== item.kind);
  if (item.kind === 'bonus') next = next.filter(q => q.kind !== 'perfectDay');
  if (item.kind === 'perfectDay' && next.some(q => q.kind === 'bonus')) return next;
  next.push(item);
  return next.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
