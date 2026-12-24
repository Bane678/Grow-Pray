// ─── What prayer reminders say ────────────────────────────────────────────────
//
// Shared by the notifications themselves (hooks/useNotifications) and by the
// examples shown in onboarding, so what people are shown is what they get.

/** How long before a prayer's time ends the second reminder comes. */
export const DEADLINE_WARNING_MINUTES = 10;

export const PRAYER_MESSAGES: Record<string, { title: string; body: string }> = {
  Fajr: {
    title: 'Time for Fajr',
    body: 'The early morning is a blessed time. Rise and pray.',
  },
  Dhuhr: {
    title: 'Time for Dhuhr',
    body: 'Step away for a moment and return to what matters most.',
  },
  Asr: {
    title: 'Time for Asr',
    body: 'The Prophet ﷺ warned you not to neglect this prayer. Answer the call.',
  },
  Maghrib: {
    title: 'Time for Maghrib',
    body: 'The day draws to a close. Hasten to your prayer.',
  },
  Isha: {
    title: 'Time for Isha',
    body: 'As night settles, close your day with dhikr and prayer.',
  },
};

export function deadlineMessage(prayer: string): { title: string; body: string } {
  return { title: `${DEADLINE_WARNING_MINUTES} minutes left for ${prayer}`, body: 'There is still time to pray it.' };
}

/** Isha has no such moment, since its time runs until dawn, so it gets an evening nudge. */
export const ISHA_LATER = { title: 'Isha is still open', body: 'There is still time to pray it before you sleep.' };
