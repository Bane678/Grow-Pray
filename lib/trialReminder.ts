// The free trial's dates, worked out the same way on the paywall and in the
// reminder that follows it, so the two can never disagree.
//
// "Today" is day 0. A 14 day trial ends on day 14, when the plan begins, and the
// reminder arrives two days earlier, on day 12. Kept free of imports so the
// tests can run it directly.

const DAY_MS = 86400000;
export const REMIND_DAYS_BEFORE_END = 2;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "3 January": how the paywall and the reminder name a day. */
export function dayLabel(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** The day a trial started now would end and the plan begin. */
export function trialEndsOn(nowMs: number, trialDays: number): Date {
  return new Date(nowMs + trialDays * DAY_MS);
}

/** The day of the trial (counting today as 0) that the reminder arrives on. */
export function reminderDay(trialDays: number): number {
  return Math.max(1, trialDays - REMIND_DAYS_BEFORE_END);
}

/**
 * When to remind someone that their trial is ending, from the store's own end
 * date. Null when there is no end date, or when that moment has passed or is
 * under an hour away, since a reminder then would only startle.
 */
export function trialReminderAt(expirationIso: string | null | undefined, nowMs: number): Date | null {
  if (!expirationIso) return null;
  const end = Date.parse(expirationIso);
  if (!Number.isFinite(end)) return null;
  const at = end - REMIND_DAYS_BEFORE_END * DAY_MS;
  if (at <= nowMs + 60 * 60 * 1000) return null;
  return new Date(at);
}

/** The reminder's words. Plain about both choices: staying needs nothing, leaving takes a minute. */
export function trialReminderText(expirationIso: string): { title: string; body: string } {
  const end = new Date(Date.parse(expirationIso));
  return {
    title: `Your free trial ends in ${REMIND_DAYS_BEFORE_END} days`,
    body: `Premium carries on from ${dayLabel(end)}. If you'd rather not, cancel before then in your iPhone's Settings, under your name, then Subscriptions.`,
  };
}
