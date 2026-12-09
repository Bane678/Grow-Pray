// Run with:  npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldAskForReview,
  recordAsk,
  parseReviewState,
  EMPTY_REVIEW_STATE,
  MIN_DAYS_BEFORE_FIRST_ASK,
  DAYS_BETWEEN_ASKS,
  type ReviewPromptState,
} from './reviewPrompt.ts';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1);
const seen = (daysAgo: number, extra: Partial<ReviewPromptState> = {}): ReviewPromptState => ({
  ...EMPTY_REVIEW_STATE,
  firstSeenAt: T0 - daysAgo * DAY,
  ...extra,
});

test('never asks before the first-seen date is recorded', () => {
  assert.equal(shouldAskForReview(EMPTY_REVIEW_STATE, 'garden-expanded', T0), false);
});

test('waits a few days, so the day-one expansion never triggers it', () => {
  assert.equal(shouldAskForReview(seen(0), 'garden-expanded', T0), false);
  assert.equal(shouldAskForReview(seen(MIN_DAYS_BEFORE_FIRST_ASK - 0.01), 'garden-expanded', T0), false);
  assert.equal(shouldAskForReview(seen(MIN_DAYS_BEFORE_FIRST_ASK), 'garden-expanded', T0), true);
});

test('a streak milestone after the waiting period asks', () => {
  assert.equal(shouldAskForReview(seen(10), 'streak-milestone', T0), true);
});

test('onboarding first-prayer delight asks on day zero, then obeys cooldown', () => {
  assert.equal(shouldAskForReview(seen(0), 'onboarding-first-prayer', T0), true);
  const asked = recordAsk(seen(0), T0);
  assert.equal(shouldAskForReview(asked, 'onboarding-first-prayer', T0 + 1 * DAY), false);
  assert.equal(shouldAskForReview(asked, 'garden-expanded', T0 + 10 * DAY), false);
  assert.equal(shouldAskForReview(asked, 'streak-milestone', T0 + DAYS_BETWEEN_ASKS * DAY), true);
});

test('respects the cooldown between asks', () => {
  const asked = recordAsk(seen(10), T0);
  assert.equal(asked.askCount, 1);
  assert.equal(shouldAskForReview(asked, 'streak-milestone', T0 + 1 * DAY), false);
  assert.equal(shouldAskForReview(asked, 'streak-milestone', T0 + (DAYS_BETWEEN_ASKS - 1) * DAY), false);
  assert.equal(shouldAskForReview(asked, 'streak-milestone', T0 + DAYS_BETWEEN_ASKS * DAY), true);
});

test('stays under Apple\'s 3-per-year cap', () => {
  let state = seen(10);
  let asks = 0;
  for (let d = 0; d < 365; d++) {
    const now = T0 + d * DAY;
    if (shouldAskForReview(state, 'streak-milestone', now)) {
      state = recordAsk(state, now);
      asks++;
    }
  }
  assert.ok(asks <= 3, `asked ${asks} times in a year`);
});

test('parses stored state defensively', () => {
  assert.deepEqual(parseReviewState(null), EMPTY_REVIEW_STATE);
  assert.deepEqual(parseReviewState('not json'), EMPTY_REVIEW_STATE);
  assert.deepEqual(parseReviewState('{"firstSeenAt":"x","askCount":null}'), EMPTY_REVIEW_STATE);
  assert.deepEqual(
    parseReviewState(JSON.stringify({ firstSeenAt: 5, lastAskedAt: 9, askCount: 2 })),
    { firstSeenAt: 5, lastAskedAt: 9, askCount: 2 },
  );
});
