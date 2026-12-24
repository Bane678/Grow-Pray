// ─── Pure prayer-time calculation core ──────────────────────────────────────────
//
// Deliberately free of React, expo, and react-native imports so it can be run and
// tested under plain Node (see lib/prayerCalc.test.ts, `npm test`). Every piece of
// date/timezone reasoning the app depends on lives HERE and is covered by tests
// that sweep dozens of cities across whole years, including DST transitions, leap
// days, and the polar circles.
//
// Written in erasable-syntax-only TypeScript (no enum/namespace/parameter
// properties) so `node lib/prayerCalc.test.ts` runs it directly with no build step.
//
// ⚠️ If you change anything in this file, run `npm test` before shipping. Prayer
// times are the app's credibility - a silently wrong time is worse than a crash.

import {
    Coordinates,
    CalculationMethod,
    CalculationParameters,
    PrayerTimes,
    Madhab as AdhanMadhab,
    HighLatitudeRule,
    PolarCircleResolution,
} from 'adhan';

export type Timings = {
    Fajr: string;
    Dhuhr: string;
    Asr: string;
    Maghrib: string;
    Isha: string;
    [key: string]: string;
};

export type PrayerDeadlines = {
    Fajr: string;      // Sunrise
    Dhuhr: string;     // Asr start
    Asr: string;       // Sunset
    Maghrib: string;   // Isha start
    Isha: string;      // Next day's Fajr
};

export type Madhab = 'hanafi' | 'standard';

export const PRAYER_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// ─── Calculation Methods ────────────────────────────────────────────────────────
// Each method maps to an adhan CalculationMethod. The fajrAngle/ishaAngle fields
// are stored for reference; the actual computation is done on-device by adhan.

export interface PrayerMethod {
    name: string;
    fajrAngle: number;        // degrees below horizon (negative), e.g. -18
    ishaAngle: number;        // degrees below horizon (negative), e.g. -17
    aladhanMethod: number;    // kept for backward compatibility only
    highLatitude?: boolean;   // signals that MoonsightingCommittee method is used
}

export const PRAYER_METHODS: Record<string, PrayerMethod> = {
    MWL: {
        name: 'Muslim World League',
        fajrAngle: -18,
        ishaAngle: -17,
        aladhanMethod: 3,
    },
    ISNA: {
        name: 'ISNA',
        fajrAngle: -15,
        ishaAngle: -15,
        aladhanMethod: 2,
    },
    EGYPT: {
        name: 'Egyptian General Authority',
        fajrAngle: -19.5,
        ishaAngle: -17.5,
        aladhanMethod: 5,
    },
    UMM_AL_QURA: {
        name: 'Umm Al-Qura (Makkah)',
        fajrAngle: -18.5,
        ishaAngle: -19,
        aladhanMethod: 4,
    },
    KARACHI: {
        name: 'Karachi',
        fajrAngle: -18,
        ishaAngle: -18,
        aladhanMethod: 1,
    },
    DUBAI: {
        name: 'Dubai',
        fajrAngle: -18.2,
        ishaAngle: -18.2,
        aladhanMethod: 12,
    },
    TURKEY: {
        name: 'Turkey (Diyanet)',
        fajrAngle: -18,
        ishaAngle: -17,
        aladhanMethod: 13,
    },
    UK: {
        // Moonsighting Committee Worldwide method, recommended for UK & North America.
        // Uses 18° Fajr/Isha angles with seasonal adjustments and automatically
        // applies the 1/7th of night rule above 55° latitude (covers all of Scotland).
        // Computed on-device by the adhan library - no API call needed.
        name: 'Moonsighting Committee (UK)',
        fajrAngle: -18,
        ishaAngle: -18,
        aladhanMethod: 3,
        highLatitude: true,
    },
};

export type PrayerMethodKey = keyof typeof PRAYER_METHODS;

/** Per-prayer minute offsets - kept for type compatibility but no longer used in UI.
 * @deprecated Replaced by automatic high-latitude method selection.
 */
export type PrayerOffsets = {
    Fajr: number; Dhuhr: number; Asr: number; Maghrib: number; Isha: number;
};
export const DEFAULT_PRAYER_OFFSETS: PrayerOffsets = {
    Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0,
};

// Map country codes → default calculation method key
export function getMethodKeyForCountry(countryCode: string): PrayerMethodKey {
    const cc = countryCode.toUpperCase();

    // High-latitude countries: standard 18° Fajr/Isha angles are unreachable in
    // summer (sun stays above ~12° below horizon). Use the Moonsighting method.
    if (['GB', 'IE', 'IS', 'NO', 'SE', 'FI'].includes(cc)) return 'UK';

    if (['FR', 'DE', 'NL', 'BE', 'AT', 'CH', 'IT', 'ES', 'PT',
         'DK', 'PL', 'CZ', 'HU', 'RO', 'BG', 'HR',
         'SK', 'SI', 'GR', 'BA', 'RS', 'ME', 'MK', 'AL', 'XK', 'LU', 'LT',
         'LV', 'EE'].includes(cc)) return 'MWL';
    if (['US', 'CA', 'MX'].includes(cc)) return 'ISNA';
    if (['SA', 'YE'].includes(cc)) return 'UMM_AL_QURA';
    if (['AE', 'OM', 'BH', 'QA', 'KW'].includes(cc)) return 'DUBAI';
    if (['EG', 'LY', 'SD'].includes(cc)) return 'EGYPT';
    if (['PK', 'IN', 'BD', 'AF', 'LK', 'NP'].includes(cc)) return 'KARACHI';
    if (['TR', 'AZ', 'KZ', 'UZ', 'TM', 'KG', 'TJ'].includes(cc)) return 'TURKEY';
    if (['MY', 'ID', 'SG', 'BN', 'PH', 'TH'].includes(cc)) return 'MWL';
    if (['MA', 'DZ', 'TN'].includes(cc)) return 'MWL';
    if (['IQ', 'JO', 'PS', 'LB', 'SY'].includes(cc)) return 'MWL';
    if (['SO', 'DJ', 'KM', 'MR', 'NG', 'GH', 'SN', 'ML', 'NE', 'CM',
         'KE', 'TZ', 'UG', 'ET'].includes(cc)) return 'EGYPT';
    if (['AU', 'NZ'].includes(cc)) return 'MWL';
    return 'MWL';
}

// ─── Fallbacks ──────────────────────────────────────────────────────────────────

export const FALLBACK_TIMINGS: Timings = {
    Fajr: '05:30', Sunrise: '07:00', Dhuhr: '12:15', Asr: '14:45',
    Sunset: '17:30', Maghrib: '17:30', Isha: '19:15',
};
export const FALLBACK_DEADLINES: PrayerDeadlines = {
    Fajr: '07:00', Dhuhr: '14:45', Asr: '17:30', Maghrib: '19:15', Isha: '05:30',
};

// ─── Timezone primitives ────────────────────────────────────────────────────────
// Everything below treats `timezone` as optional. When it is absent the device's
// own clock is authoritative, which is correct for GPS mode: the device IS at the
// prayer location. When a manual city is set, `timezone` is that city's IANA zone
// and every wall-clock question is answered in THAT zone, never the device's.

export interface ZonedParts {
    year: number;
    month: number;   // 1-12
    day: number;     // 1-31
    hour: number;    // 0-23
    minute: number;  // 0-59
}

/**
 * Break a UTC instant into wall-clock calendar parts for a given IANA timezone.
 * Falls back to device-local parts when no (or an invalid) timezone is supplied.
 * This is DST-correct by construction: Intl resolves the offset in effect at that
 * exact instant, so it needs no table of transition dates and never goes stale.
 */
export function zonedParts(date: Date, timezone?: string): ZonedParts {
    if (timezone) {
        try {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                year: 'numeric', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hour12: false,
            }).formatToParts(date);
            const pick = (t: string) => parts.find(p => p.type === t)?.value ?? '0';
            const hour = parseInt(pick('hour'), 10);
            return {
                year: parseInt(pick('year'), 10),
                month: parseInt(pick('month'), 10),
                day: parseInt(pick('day'), 10),
                // Some ICU versions render midnight as '24' under hour12:false.
                hour: hour === 24 ? 0 : hour,
                minute: parseInt(pick('minute'), 10),
            };
        } catch {
            // Invalid timezone string - fall through to device-local.
        }
    }
    return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        hour: date.getHours(),
        minute: date.getMinutes(),
    };
}

/**
 * Stable 'YYYY-MM-DD' identity for "which day is it at the prayer location".
 * This is the key the app compares against to detect that a new day has begun and
 * the cached times must be recomputed.
 */
export function localDayKey(date: Date, timezone?: string): string {
    const p = zonedParts(date, timezone);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/**
 * Which prayer day it is, as a `toDateString()` string ("Sat Dec 19 2026").
 *
 * A day of prayers runs from Fajr to Fajr, not midnight to midnight: at half
 * past twelve, last night's Isha can still be prayed and belongs to yesterday.
 * Everything that records, resets or judges a day's prayers uses this. Read in
 * the prayer location's own timezone, so a chosen city abroad turns over at ITS
 * Fajr rather than at the phone's midnight.
 */
export function prayerDayAt(now: Date, fajr: string, timezone?: string): string {
    const p = zonedParts(now, timezone);
    const beforeFajr = p.hour * 60 + p.minute < timeToMinutes(fajr);
    // Noon, so a clock change can never push the date onto a neighbouring day.
    return new Date(p.year, p.month - 1, p.day - (beforeFajr ? 1 : 0), 12).toDateString();
}

/** Minutes since midnight at the prayer location. */
export function tzMinutes(date: Date, timezone?: string): number {
    const p = zonedParts(date, timezone);
    return p.hour * 60 + p.minute;
}

/** Format an absolute instant as HH:MM wall-clock at the prayer location. */
export function dateToHHMM(date: Date | undefined, timezone?: string): string {
    if (!date || isNaN(date.getTime())) return '00:00';
    const p = zonedParts(date, timezone);
    return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** 'HH:MM' → minutes since midnight. */
export function timeToMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
}

// ─── Core computation ───────────────────────────────────────────────────────────

export function getAdhanParams(key: PrayerMethodKey, coordinates: Coordinates): CalculationParameters {
    let params: CalculationParameters;
    switch (key) {
        case 'UK':          params = CalculationMethod.MoonsightingCommittee(); break;
        case 'ISNA':        params = CalculationMethod.NorthAmerica(); break;
        case 'EGYPT':       params = CalculationMethod.Egyptian(); break;
        case 'UMM_AL_QURA': params = CalculationMethod.UmmAlQura(); break;
        case 'KARACHI':     params = CalculationMethod.Karachi(); break;
        case 'DUBAI':       params = CalculationMethod.Dubai(); break;
        case 'TURKEY':      params = CalculationMethod.Turkey(); break;
        case 'MWL':
        default:            params = CalculationMethod.MuslimWorldLeague(); break;
    }
    // adhan's own recommendation for the latitude. Measured behaviour (see the
    // suite): it returns MiddleOfTheNight below ~48° and SeventhOfTheNight at every
    // latitude above it - it does NOT switch to TwilightAngle higher up, whatever
    // its docs imply. Verified across 45/50/55/60/64/69/78°.
    params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
    // If sunrise/sunset are undefined (polar circles) use the nearest sane day.
    params.polarCircleResolution = PolarCircleResolution.AqrabYaum;
    return params;
}

/**
 * Above this latitude adhan cannot produce a coherent day, whatever high-latitude
 * rule or polar resolution it is given.
 *
 * Measured, not assumed: sweeping every day of 2024 and 2026, the first latitude
 * at which the six prayers stop being strictly ordered is 66° (33 broken days per
 * two years); by 69.6° (Tromsø) it is 137, and at 78.2° (Longyearbyen) worse. The
 * failure is inherent rather than a library bug - during polar day and polar night
 * there is no sunset and no shadow of the required length, so Maghrib and Asr are
 * genuinely undefined and adhan emits Asr *after* Maghrib.
 *
 * 65° is the last latitude that is clean year-round with a margin. Everything at
 * or below it (including Reykjavík at 64.1°, which is clean on every single day)
 * computes normally.
 */
export const MAX_RELIABLE_LATITUDE = 65;

/**
 * Build the Date handed to adhan for a given calendar day.
 *
 * adhan reads only the *device-local* year/month/day off this Date, so we must
 * construct it from the calendar day at the PRAYER LOCATION, not from the device's
 * own date. Without this, a user in London with a manual city in Auckland gets
 * yesterday's Auckland times for ~12 hours a day.
 *
 * Anchored at noon rather than midnight: a handful of zones (historically Brazil,
 * and any zone that springs forward at 00:00) have no 00:00 wall-clock on some
 * days, and a ±1h DST shift around midnight can silently land on the wrong date.
 * Noon has ~12h of slack in both directions, so it can never cross a day boundary.
 */
export function adhanDateFor(year: number, month: number, day: number): Date {
    // JS normalises overflow (day 32 → next month, Feb 30 → Mar), which gives us
    // correct month-end, year-end and leap-year rollover for free.
    return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export interface ComputeInput {
    lat: number;
    lng: number;
    methodKey: PrayerMethodKey;
    madhab: Madhab;
    /** IANA zone of the prayer location. Omit for GPS mode (device is there). */
    timezone?: string;
    /** The instant to compute "today" from. Defaults to now. */
    now?: Date;
}

export interface PrayerInstants {
    Fajr: Date;
    Sunrise: Date;
    Dhuhr: Date;
    Asr: Date;
    Maghrib: Date;
    Isha: Date;
}

export interface ComputedDay {
    timings: Timings;
    deadlines: PrayerDeadlines;
    /** The calendar day at the prayer location these timings describe. */
    dayKey: string;
    /**
     * The same six times as absolute instants.
     *
     * The `timings` strings are wall-clock only and therefore ambiguous at high
     * latitude, where Isha (and in Iceland even Maghrib) can fall *after* local
     * midnight and so render as e.g. "00:23" - a smaller number than Fajr. Any
     * logic that needs to order prayers or measure a gap must use these instants,
     * not the strings. Strings are for display; instants are for arithmetic.
     */
    instants: PrayerInstants;
    /**
     * Set when the location sits beyond MAX_RELIABLE_LATITUDE and the times were
     * therefore derived at the nearest usable latitude instead (Aqrab al-Bilad).
     * Holds the latitude actually used. `null` for virtually every user - it only
     * becomes non-null above 65°, i.e. Tromsø, Svalbard, northern Finland.
     * The UI should disclose it rather than present these as locally computed.
     */
    approximatedFromLatitude: number | null;
}

/**
 * Compute one full day of prayer times for a location.
 *
 * Correct across DST (all wall-clock rendering goes through Intl at the actual
 * instant), leap years and month/year boundaries (date arithmetic via JS Date
 * overflow normalisation), timezone mismatch (the location's calendar day drives
 * the computation), and the polar circles (AqrabYaum).
 */
export function computePrayerDay(input: ComputeInput): ComputedDay {
    // Which calendar day is it *where the prayers are*?
    const here = zonedParts(input.now ?? new Date(), input.timezone);
    return computeCalendarDay(input, here.year, here.month, here.day);
}

/**
 * Compute a specific calendar day at the location, given explicitly.
 *
 * Kept separate from computePrayerDay so multi-day scheduling can step the
 * calendar directly. Deriving each successive day by re-deriving it from an
 * instant would be wrong: an anchor built in device-local time and then read
 * back through a distant timezone can land on the neighbouring day.
 */
function computeCalendarDay(
    input: ComputeInput,
    year: number,
    month: number,
    day: number,
): ComputedDay {
    const { lat, lng, methodKey, madhab, timezone } = input;

    // Aqrab al-Bilad: beyond the reliable band, follow the nearest latitude where
    // the signs of the prayer times are actually discernible, keeping the user's
    // own longitude (and therefore their solar noon) intact.
    const beyondReliable = Math.abs(lat) > MAX_RELIABLE_LATITUDE;
    const calcLat = beyondReliable
        ? Math.sign(lat) * MAX_RELIABLE_LATITUDE
        : lat;
    const approximatedFromLatitude = beyondReliable ? calcLat : null;

    const coordinates = new Coordinates(calcLat, lng);
    const params = getAdhanParams(methodKey, coordinates);
    params.madhab = madhab === 'hanafi' ? AdhanMadhab.Hanafi : AdhanMadhab.Shafi;

    const today = adhanDateFor(year, month, day);
    const tomorrow = adhanDateFor(year, month, day + 1);

    const pt = new PrayerTimes(coordinates, today, params);
    const ptTomorrow = new PrayerTimes(coordinates, tomorrow, params);

    const fmt = (d: Date | undefined) => dateToHHMM(d, timezone);
    const timings: Timings = {
        Fajr:    fmt(pt.fajr),
        Sunrise: fmt(pt.sunrise),
        Dhuhr:   fmt(pt.dhuhr),
        Asr:     fmt(pt.asr),
        Sunset:  fmt(pt.maghrib),
        Maghrib: fmt(pt.maghrib),
        Isha:    fmt(pt.isha),
    };
    const deadlines: PrayerDeadlines = {
        Fajr:    timings.Sunrise,
        Dhuhr:   timings.Asr,
        Asr:     timings.Sunset,
        Maghrib: timings.Isha,
        Isha:    fmt(ptTomorrow.fajr),
    };

    const instants: PrayerInstants = {
        Fajr: pt.fajr, Sunrise: pt.sunrise, Dhuhr: pt.dhuhr,
        Asr: pt.asr, Maghrib: pt.maghrib, Isha: pt.isha,
    };

    // Read the day back off the normalised anchor so month/year/leap rollover
    // (day 32, Feb 30, …) produces the real calendar day, not the raw input.
    const dayKey = `${today.getFullYear()}-` +
        `${String(today.getMonth() + 1).padStart(2, '0')}-` +
        `${String(today.getDate()).padStart(2, '0')}`;

    return {
        timings,
        deadlines,
        dayKey,
        instants,
        approximatedFromLatitude,
    };
}

/**
 * Compute `days` consecutive days of prayer times, starting with today at the
 * prayer location.
 *
 * Exists for notification scheduling. A repeating daily alarm fixed to one
 * wall-clock time cannot track prayer times, because they move - Maghrib and Isha
 * drift by roughly two minutes a day, so an alarm set once is an hour wrong within
 * a month. Scheduling a rolling window of individually-dated alarms is the only
 * way to stay accurate for a user who does not open the app.
 */
/**
 * How many days of prayer times to keep scheduled ahead.
 *
 * Bounded by iOS, which holds at most 64 pending local notifications and silently
 * drops the rest. Ten days × 5 prayers = 50, leaving room for the deadline
 * warnings, the reflection reminder and the two garden-decay alerts (~58 total).
 * Raising this without re-counting the other schedulers will start losing alarms.
 */
export const PRAYER_SCHEDULE_DAYS = 10;

export function computeUpcomingDays(input: ComputeInput, days: number): ComputedDay[] {
    const here = zonedParts(input.now ?? new Date(), input.timezone);
    const out: ComputedDay[] = [];
    for (let i = 0; i < days; i++) {
        // Stepping the day number and letting Date normalise it handles month
        // ends, year ends and leap days without any special-casing.
        out.push(computeCalendarDay(input, here.year, here.month, here.day + i));
    }
    return out;
}

/**
 * Which prayer is next, evaluated on the prayer location's clock.
 *
 * Handles Isha falling after midnight (common at high latitude in summer, where
 * Isha can land at 00:30): any prayer whose wall-clock time is earlier than the
 * prayer before it is understood to belong to the following day.
 */
export function nextPrayerFrom(timings: Timings, now?: Date, timezone?: string): string {
    const currentMinutes = tzMinutes(now ?? new Date(), timezone);

    let prev = -1;
    let dayOffset = 0;
    for (const prayer of PRAYER_ORDER) {
        const raw = timings[prayer];
        if (!raw) continue;
        let mins = timeToMinutes(raw);
        // Wrapped past midnight relative to the previous prayer → next day.
        if (mins < prev) dayOffset = 24 * 60;
        mins += dayOffset;
        prev = mins - dayOffset;
        if (mins > currentMinutes) return prayer;
    }
    // Everything today has passed - the next one is tomorrow's Fajr.
    return 'Fajr';
}

// ─── Arithmetic on absolute instants ────────────────────────────────────────────
//
// Everything below works on `ComputedDay.instants`, never on the "HH:MM" strings.
// The strings are wall-clock at the PRAYER LOCATION. Rebuilding a Date from one
// with `setHours` silently reinterprets it on the DEVICE's clock, which is only
// right when the two share a timezone. With a manually chosen city abroad that
// put the countdown out by the whole offset between the two zones.

export type PrayerName = typeof PRAYER_ORDER[number];

const valid = (d: Date | undefined): d is Date => !!d && !isNaN(d.getTime());

/**
 * The next prayer to begin after `now`, and the one before it, as instants.
 *
 * `window` is the rolling list from `computeUpcomingDays`, today first. Returns
 * null when there is no window or every instant in it has passed, so the caller
 * can fall back to the wall-clock strings.
 */
export function nextPrayerInstant(
    window: ComputedDay[] | null | undefined,
    now: Date,
): { prayer: PrayerName; at: Date; previousAt: Date | null } | null {
    if (!window || window.length === 0) return null;
    const t = now.getTime();
    let previousAt: Date | null = null;
    for (const day of window) {
        for (const prayer of PRAYER_ORDER) {
            const at = day.instants[prayer];
            if (!valid(at)) continue;
            if (at.getTime() > t) return { prayer, at, previousAt };
            previousAt = at;
        }
    }
    return null;
}

/**
 * Which prayer's window is open at `now`, or null between sunrise and Dhuhr
 * when none is.
 *
 * Before today's Fajr the open window is still last night's Isha. The window
 * ends where the app's deadlines put it: Fajr at sunrise, each of the others at
 * the start of the next prayer, Isha at the following Fajr.
 */
export function openPrayerWindow(
    window: ComputedDay[] | null | undefined,
    now: Date,
): PrayerName | null {
    const today = window?.[0];
    if (!today) return null;
    const i = today.instants;
    if (![i.Fajr, i.Sunrise, i.Dhuhr, i.Asr, i.Maghrib, i.Isha].every(valid)) return null;
    const t = now.getTime();
    if (t < i.Fajr.getTime()) return 'Isha';
    if (t < i.Sunrise.getTime()) return 'Fajr';
    if (t < i.Dhuhr.getTime()) return null;
    if (t < i.Asr.getTime()) return 'Dhuhr';
    if (t < i.Maghrib.getTime()) return 'Asr';
    if (t < i.Isha.getTime()) return 'Maghrib';
    return 'Isha';
}

/**
 * Every "time for X" alert to book from the rolling window.
 *
 * A prayer already logged is skipped, but only on the day it was logged for.
 * Between midnight and Fajr the log still describes yesterday while the window
 * already starts at today; matching on the name alone silenced all of today's
 * alerts for anyone who logged Isha after midnight.
 *
 * `notBefore` holds everything back until Period Mode ends. The alerts after
 * that moment are booked anyway, because the app may well not be opened on the
 * day it ends.
 */
export function startAlerts(
    window: ComputedDay[] | null | undefined,
    completed: ReadonlySet<string>,
    completedDay: string | null,
    now: Date,
    notBefore: Date | null = null,
): { prayer: PrayerName; dayKey: string; at: Date }[] {
    const from = Math.max(now.getTime(), notBefore?.getTime() ?? 0);
    const out: { prayer: PrayerName; dayKey: string; at: Date }[] = [];
    for (const day of window ?? []) {
        for (const prayer of PRAYER_ORDER) {
            const at = day.instants[prayer];
            if (!valid(at) || at.getTime() <= from) continue;
            if (day.dayKey === completedDay && completed.has(prayer)) continue;
            out.push({ prayer, dayKey: day.dayKey, at });
        }
    }
    return out;
}

/**
 * When to warn that a prayer's window is about to close, for today's prayers
 * that are not yet logged.
 *
 * Isha is left out on purpose: its window runs to the next Fajr, so the warning
 * would land around ten minutes before dawn. It never fired before either.
 */
export function deadlineWarnings(
    window: ComputedDay[] | null | undefined,
    completed: ReadonlySet<string>,
    now: Date,
    minutesBefore: number,
    /** The day `completed` describes ('YYYY-MM-DD'). Omit when it is today's. */
    completedDay?: string | null,
): { prayer: PrayerName; at: Date }[] {
    const today = window?.[0];
    if (!today) return [];
    const logged = completedDay === undefined || completedDay === today.dayKey;
    const i = today.instants;
    const closes: [PrayerName, Date][] = [
        ['Fajr', i.Sunrise],
        ['Dhuhr', i.Asr],
        ['Asr', i.Maghrib],
        ['Maghrib', i.Isha],
    ];
    const out: { prayer: PrayerName; at: Date }[] = [];
    for (const [prayer, end] of closes) {
        if (logged && completed.has(prayer)) continue;
        if (!valid(end)) continue;
        const at = new Date(end.getTime() - minutesBefore * 60_000);
        if (at.getTime() <= now.getTime()) continue;
        out.push({ prayer, at });
    }
    return out;
}

/**
 * The second reminder for the prayers someone said they find hardest, on every
 * day of the window. Unlike the warnings above, these don't depend on the app
 * being opened that day: a second reminder for Fajr is no use if it is only
 * booked once Fajr's owner is already awake.
 *
 * It comes `minutesBefore` the prayer's time ends. Isha's time runs until dawn,
 * so its second reminder comes an hour after it begins instead.
 */
export function secondReminders(
    window: ComputedDay[] | null | undefined,
    prayers: readonly PrayerName[],
    completed: ReadonlySet<string>,
    completedDay: string | null,
    now: Date,
    minutesBefore: number,
    notBefore: Date | null = null,
): { prayer: PrayerName; dayKey: string; at: Date }[] {
    const from = Math.max(now.getTime(), notBefore?.getTime() ?? 0);
    const out: { prayer: PrayerName; dayKey: string; at: Date }[] = [];
    for (const day of window ?? []) {
        const i = day.instants;
        const ends: Partial<Record<PrayerName, Date>> = { Fajr: i.Sunrise, Dhuhr: i.Asr, Asr: i.Maghrib, Maghrib: i.Isha };
        for (const prayer of prayers) {
            if (day.dayKey === completedDay && completed.has(prayer)) continue;
            const end = ends[prayer];
            const at = prayer === 'Isha' ? i.Isha.getTime() + 60 * 60_000 : (end?.getTime() ?? NaN) - minutesBefore * 60_000;
            // Never before the prayer itself has begun.
            if (!Number.isFinite(at) || at <= from || at <= i[prayer].getTime()) continue;
            out.push({ prayer, dayKey: day.dayKey, at: new Date(at) });
        }
    }
    return out;
}

/**
 * How many days of alerts to book. iOS keeps at most 64 pending notifications
 * and drops the rest, and each second reminder takes a slot on every day, so
 * the window is shorter for those who have them: 10 x 5, 8 x 6 or 7 x 7.
 */
export function scheduleDays(secondReminderCount: number): number {
    return secondReminderCount <= 0 ? PRAYER_SCHEDULE_DAYS : secondReminderCount === 1 ? 8 : 7;
}

// ─── A chosen city against the phone's own clock ──────────────────────────────
//
// Prayers unlock by the chosen city's clock. Someone in London who picked Cairo
// could tick Maghrib about an hour early, or pick New York to keep a missed
// prayer open for hours. iPhones set their own clock when they travel, so a
// real traveller's phone always matches the city they are in: a city on a
// different clock means the person is not there.

/** Minutes a zone's clock is ahead of UTC at `date`. With no zone, the phone's. */
export function utcOffsetMinutes(date: Date, timezone?: string): number {
    if (!timezone) return -date.getTimezoneOffset();
    const p = zonedParts(date, timezone);
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const minute = Math.floor(date.getTime() / 60000) * 60000;
    return Math.round((wall - minute) / 60000);
}

/**
 * How many minutes a city's clock is ahead of the phone's (behind is
 * negative). 0 means the city can be used.
 *
 * Without the city's zone (its look-up failed, or it was saved by an older
 * version) the clock is estimated from longitude, an hour per 15 degrees.
 * Countries stretch their zones well past those bands (Spain is an hour ahead
 * of its longitude), so then only a gap of two hours or more counts.
 */
export function cityClockGap(
    city: { lng: number; timezone?: string },
    now: Date,
    phoneOffset: number = -now.getTimezoneOffset(),
): number {
    if (city.timezone) return utcOffsetMinutes(now, city.timezone) - phoneOffset;
    const estimate = Math.round(city.lng / 15) * 60;
    return Math.abs(estimate - phoneOffset) >= 120 ? estimate - phoneOffset : 0;
}

/** What to tell someone whose chosen city is on a different clock to their phone. */
export function cityClockMessage(city: string, gapMinutes: number): string {
    const total = Math.abs(gapMinutes);
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const amount = [
        hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '',
        minutes ? `${minutes} minutes` : '',
    ].filter(Boolean).join(' ');
    return `${city}'s clock is ${amount} ${gapMinutes > 0 ? 'ahead of' : 'behind'} your phone's. `
        + 'Prayer times follow the clock where you are, so choose a city in your own time zone, or use your current location.';
}
