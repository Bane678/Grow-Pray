// ─── Onboarding: its steps, its words and what its answers set up ─────────────
//
// Pure logic only, so it can be tested without a phone. The screens live in
// components/onboarding/.

import type { PrayerName } from './prayerCalc';

export const STEPS = [
  'welcome', 'ayah', 'niyyah', 'plant', 'hardest', 'blockers', 'you',
  'where', 'times', 'remind', 'first', 'ahead', 'ready', 'premium', 'lastLook',
] as const;
export type StepKind = (typeof STEPS)[number];

export const NIYYAHS = [
  { id: '5_on_time', icon: 'calendar-check', text: 'I intend to pray all five on time' },
  { id: 'fajr', icon: 'alarm', text: 'I intend to wake for Fajr, consistently' },
  { id: 'consistency', icon: 'sprout', text: 'I intend to build a routine that lasts' },
  { id: 'focus', icon: 'heart-outline', text: 'I intend to be more present in salah' },
  { id: 'character', icon: 'moon-waning-crescent', text: 'I intend to come back to my prayers' },
] as const;

// Each choice answers straight away with something the app really does. Keep
// these true: if a feature changes, its line here changes with it.
export const BLOCKERS = [
  { id: 'waking_up', icon: 'alarm', text: 'Waking up for Fajr', help: 'You’ll get a second reminder before Fajr ends.' },
  { id: 'distractions', icon: 'cellphone', text: 'My phone distracts me', help: 'No ads, no feed. Mark your prayer and go.' },
  { id: 'forgetting', icon: 'bell-outline', text: 'I forget the time', help: 'A reminder as each prayer begins.' },
  { id: 'busy', icon: 'run', text: 'A busy schedule', help: 'Marking a prayer takes one tap.' },
  { id: 'motivation', icon: 'heart-outline', text: 'Low motivation or iman', help: 'Every prayer you mark brings your garden to life.' },
  { id: 'focus', icon: 'brain', text: 'Losing focus in prayer', help: 'Adhkar and a tasbih for after your salah.' },
] as const;

const PRAYER_NAMES: readonly PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const isPrayer = (v: unknown): v is PrayerName => PRAYER_NAMES.includes(v as PrayerName);

export type Asked = 'unasked' | 'granted' | 'denied';

/** Everything answered so far. Saved after every step, so closing the app loses nothing. */
export interface Progress {
  step: StepKind;
  goal: string | null;
  planted: boolean;
  plantedAt: number | null;
  hardest: PrayerName | 'all' | null;
  blockers: string[];
  name: string;
  gender: 'female' | 'male' | null;
  madhab: 'standard' | 'hanafi';
  location: Asked;
  reminders: Asked;
  /** The prayer they said they had prayed, and when they said so. */
  marked: { prayer: PrayerName; answeredAt: number } | null;
  /** They said "Not yet", so the sapling is watered with dhikr instead. */
  later: boolean;
  watered: boolean;
}

export const FRESH: Progress = {
  step: 'welcome', goal: null, planted: false, plantedAt: null, hardest: null, blockers: [],
  name: '', gender: null, madhab: 'standard', location: 'unasked', reminders: 'unasked', marked: null,
  later: false, watered: false,
};

const asked = (v: unknown): Asked => (v === 'granted' || v === 'denied' ? v : 'unasked');
const time = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Reads saved progress back, dropping anything that no longer makes sense. */
export function readProgress(raw: string | null | undefined): Progress {
  let v: any;
  try { v = JSON.parse(raw ?? 'null'); } catch { return FRESH; }
  if (!v || typeof v !== 'object' || !STEPS.includes(v.step)) return FRESH;
  const goal = NIYYAHS.some((n) => n.id === v.goal) ? (v.goal as string) : null;
  const marked = v.marked && isPrayer(v.marked.prayer) && time(v.marked.answeredAt) !== null
    ? { prayer: v.marked.prayer as PrayerName, answeredAt: v.marked.answeredAt as number }
    : null;
  // Past the planting there is always an intention; without one, choose it again.
  const step: StepKind = !goal && STEPS.indexOf(v.step) > STEPS.indexOf('niyyah') ? 'niyyah' : v.step;
  return {
    step,
    goal,
    planted: goal !== null && v.planted === true,
    plantedAt: time(v.plantedAt),
    hardest: isPrayer(v.hardest) || v.hardest === 'all' ? v.hardest : null,
    blockers: Array.isArray(v.blockers) ? BLOCKERS.map((b) => b.id as string).filter((id) => v.blockers.includes(id)) : [],
    name: typeof v.name === 'string' ? v.name : '',
    gender: v.gender === 'female' || v.gender === 'male' ? v.gender : null,
    madhab: v.madhab === 'hanafi' ? 'hanafi' : 'standard',
    location: asked(v.location),
    reminders: asked(v.reminders),
    marked,
    later: v.later === true,
    watered: v.watered === true,
  };
}

/** "I intend to…" with its full stop, as it is planted and quoted back. */
export function niyyahText(goal: string | null): string {
  const n = NIYYAHS.find((x) => x.id === goal);
  return n ? `${n.text}.` : '';
}

/** The prayers that get a second reminder: the hardest one, and Fajr if waking is the trouble. */
export function secondReminderPrayers(p: Pick<Progress, 'hardest' | 'blockers'>): PrayerName[] {
  const out: PrayerName[] = [];
  if (p.hardest && p.hardest !== 'all') out.push(p.hardest);
  if (p.blockers.includes('waking_up') && !out.includes('Fajr')) out.push('Fajr');
  return out;
}

/** Stored list, checked. Anything unreadable means none. */
export function readSecondReminders(raw: string | null | undefined): PrayerName[] {
  try {
    const v = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? PRAYER_NAMES.filter((p) => v.includes(p)) : [];
  } catch {
    return [];
  }
}

export interface ReadyLine { icon: string; text: string; detail?: string }

/** What is set up for them, and only what really is. */
export function readyLines(p: Progress): ReadyLine[] {
  const lines: ReadyLine[] = [];
  if (p.reminders === 'granted') {
    const second = secondReminderPrayers(p);
    if (second.length === 0) lines.push({ icon: 'bell-outline', text: 'A reminder as each prayer begins' });
    for (const prayer of second) {
      lines.push({
        icon: 'alarm',
        // Isha runs until dawn, so its second reminder comes in the evening instead.
        text: prayer === 'Isha' ? 'A second reminder an hour after Isha begins' : `A second reminder before ${prayer} ends`,
      });
    }
  }
  lines.push({ icon: 'snowflake', text: 'One streak freeze to start you off', detail: 'It keeps your streaks if you miss a prayer.' });
  if (p.gender === 'female') lines.push({ icon: 'moon-waning-crescent', text: 'Hayd Days, whenever you need them' });
  return lines;
}

/** 24 hour "15:57" as the app writes times everywhere else: "3:57pm". */
export function clock12(time24: string): string {
  const [h, m] = time24.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`;
}
