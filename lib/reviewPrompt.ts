// ─── When to ask for an App Store rating ────────────────────────────────────────
//
// Deliberately free of React, expo, and react-native imports so it can be run and
// tested under plain Node (see reviewPrompt.test.ts). The hook in
// hooks/useReviewPrompt.ts does the storage and the native call.
//
// The ask only ever follows a moment the user just celebrated (a 7/30/100-day
// streak, or a garden expansion they chose to take), never a cold launch, and
// never in the first few days: the first expansion lands around the 5th prayer,
// which is too soon for anyone to have an opinion of the app.
//
// Apple shows the system sheet at most 3 times in 365 days per user and may
// silently show nothing, so "asked" here means "we requested it". The cooldown
// keeps us well under Apple's cap so each request has a real chance of showing.

export type ReviewMoment = 'onboarding-first-prayer' | 'streak-milestone' | 'garden-expanded';

export interface ReviewPromptState {
  /** First time this build saw the user (ms). Existing users get "now" on update. */
  firstSeenAt: number | null;
  /** Last time we requested the sheet (ms). */
  lastAskedAt: number | null;
  /** How many times we've requested it, ever. */
  askCount: number;
}

export const EMPTY_REVIEW_STATE: ReviewPromptState = {
  firstSeenAt: null,
  lastAskedAt: null,
  askCount: 0,
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const MIN_DAYS_BEFORE_FIRST_ASK = 3;
// 365 / 3 rounded up, plus a margin: at 120 days a fourth ask would land on
// day 360, inside the same 365-day window, where Apple drops it.
export const DAYS_BETWEEN_ASKS = 125;

export function shouldAskForReview(
  state: ReviewPromptState,
  moment: ReviewMoment,
  now: number,
): boolean {
  if (state.firstSeenAt === null) return false;
  if (moment !== 'onboarding-first-prayer' && now - state.firstSeenAt < MIN_DAYS_BEFORE_FIRST_ASK * DAY_MS) {
    return false;
  }
  if (state.lastAskedAt !== null && now - state.lastAskedAt < DAYS_BETWEEN_ASKS * DAY_MS) return false;
  return true;
}

export function recordAsk(state: ReviewPromptState, now: number): ReviewPromptState {
  return { ...state, lastAskedAt: now, askCount: state.askCount + 1 };
}

/** Parse whatever is in storage, falling back to an empty state on anything odd. */
export function parseReviewState(raw: string | null): ReviewPromptState {
  if (!raw) return { ...EMPTY_REVIEW_STATE };
  try {
    const v = JSON.parse(raw);
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    return {
      firstSeenAt: num(v?.firstSeenAt),
      lastAskedAt: num(v?.lastAskedAt),
      askCount: num(v?.askCount) ?? 0,
    };
  } catch {
    return { ...EMPTY_REVIEW_STATE };
  }
}
