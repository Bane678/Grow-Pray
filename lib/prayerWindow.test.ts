// Run with:  npm test
//
// Countdown, open-window and deadline-warning arithmetic on absolute instants.
// These are the regression tests for the manual-city countdown that read 20h 54m
// instead of 1h 54m, the deadline warning sent for a prayer already logged, and
// the onboarding question that offered a prayer whose window had closed.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
    computeUpcomingDays,
    nextPrayerInstant,
    openPrayerWindow,
    deadlineWarnings,
    PRAYER_ORDER,
    type ComputeInput,
} from './prayerCalc.ts';

const NEW_YORK: ComputeInput = {
    lat: 40.71, lng: -74.01, timezone: 'America/New_York', methodKey: 'ISNA', madhab: 'standard',
};
const LONDON: ComputeInput = {
    lat: 51.5074, lng: -0.1278, timezone: 'Europe/London', methodKey: 'UK', madhab: 'standard',
};
const REYKJAVIK: ComputeInput = {
    lat: 64.1466, lng: -21.9426, timezone: 'Atlantic/Reykjavik', methodKey: 'UK', madhab: 'standard',
};

const windowAt = (input: ComputeInput, now: Date, days = 3) => computeUpcomingDays({ ...input, now }, days);
const minutes = (ms: number) => Math.round(ms / 60_000);

// ─── nextPrayerInstant ──────────────────────────────────────────────────────────

test('manual city: the countdown is to the real instant, whatever zone the device is in', () => {
    // 15:00 UTC on 18 Dec 2026 is 10:00 in New York; Dhuhr there is 11:54.
    const now = new Date('2026-12-18T15:00:00Z');
    const next = nextPrayerInstant(windowAt(NEW_YORK, now), now);
    assert.ok(next);
    assert.equal(next.prayer, 'Dhuhr');
    assert.equal(minutes(next.at.getTime() - now.getTime()), 114); // 1h 54m, not 20h 54m
});

test('the answer does not depend on the process timezone', () => {
    const now = new Date('2026-12-18T15:00:00Z');
    const expected = nextPrayerInstant(windowAt(NEW_YORK, now), now)!.at.getTime();
    const original = process.env.TZ;
    try {
        for (const tz of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles', 'Europe/London']) {
            process.env.TZ = tz;
            assert.equal(nextPrayerInstant(windowAt(NEW_YORK, now), now)!.at.getTime(), expected, tz);
        }
    } finally {
        if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
    }
});

test('walks through the day in order and returns the prayer before as previousAt', () => {
    const start = new Date('2026-12-18T00:30:00Z');
    const window = windowAt(LONDON, start);
    const today = window[0].instants;
    const order = PRAYER_ORDER.map(p => today[p]);
    for (let k = 0; k < order.length; k++) {
        const justBefore = new Date(order[k].getTime() - 60_000);
        const next = nextPrayerInstant(window, justBefore)!;
        assert.equal(next.prayer, PRAYER_ORDER[k]);
        assert.equal(next.at.getTime(), order[k].getTime());
        if (k > 0) assert.equal(next.previousAt!.getTime(), order[k - 1].getTime());
    }
});

test("after Isha the next prayer is tomorrow's Fajr, a few hours away, never 24", () => {
    const start = new Date('2026-12-18T12:00:00Z');
    const window = windowAt(LONDON, start);
    const afterIsha = new Date(window[0].instants.Isha.getTime() + 60_000);
    const next = nextPrayerInstant(window, afterIsha)!;
    assert.equal(next.prayer, 'Fajr');
    assert.equal(next.at.getTime(), window[1].instants.Fajr.getTime());
    assert.equal(next.previousAt!.getTime(), window[0].instants.Isha.getTime());
    const hours = (next.at.getTime() - afterIsha.getTime()) / 3_600_000;
    assert.ok(hours > 6 && hours < 16, `${hours}h`);
});

test('before the first Fajr in the window there is no previous instant', () => {
    const start = new Date('2026-12-18T12:00:00Z');
    const window = windowAt(LONDON, start);
    const early = new Date(window[0].instants.Fajr.getTime() - 3_600_000);
    const next = nextPrayerInstant(window, early)!;
    assert.equal(next.prayer, 'Fajr');
    assert.equal(next.previousAt, null);
});

test('Isha after local midnight (Reykjavik, midsummer) still follows Maghrib', () => {
    const now = new Date('2027-06-21T14:00:00Z');
    const window = windowAt(REYKJAVIK, now);
    const i = window[0].instants;
    assert.ok(i.Isha.getTime() > i.Maghrib.getTime());
    const next = nextPrayerInstant(window, new Date(i.Maghrib.getTime() + 60_000))!;
    assert.equal(next.prayer, 'Isha');
    assert.equal(next.at.getTime(), i.Isha.getTime());
});

test('no window, an empty window, or a window wholly in the past gives null', () => {
    const now = new Date('2026-12-18T15:00:00Z');
    assert.equal(nextPrayerInstant(null, now), null);
    assert.equal(nextPrayerInstant([], now), null);
    const stale = windowAt(LONDON, new Date('2026-12-01T12:00:00Z'), 2);
    assert.equal(nextPrayerInstant(stale, now), null);
});

// ─── openPrayerWindow ───────────────────────────────────────────────────────────

test('each prayer is open from its start until the next one begins', () => {
    const window = windowAt(LONDON, new Date('2026-12-18T12:00:00Z'));
    const i = window[0].instants;
    const mid = (a: Date, b: Date) => new Date((a.getTime() + b.getTime()) / 2);
    assert.equal(openPrayerWindow(window, mid(i.Fajr, i.Sunrise)), 'Fajr');
    assert.equal(openPrayerWindow(window, mid(i.Dhuhr, i.Asr)), 'Dhuhr');
    assert.equal(openPrayerWindow(window, mid(i.Asr, i.Maghrib)), 'Asr');
    assert.equal(openPrayerWindow(window, mid(i.Maghrib, i.Isha)), 'Maghrib');
    assert.equal(openPrayerWindow(window, new Date(i.Isha.getTime() + 60_000)), 'Isha');
});

test('between sunrise and Dhuhr no window is open', () => {
    // London, 8 Feb 2027, 10:00 - the case where onboarding offered Fajr.
    const now = new Date('2027-02-08T10:00:00Z');
    assert.equal(openPrayerWindow(windowAt(LONDON, now), now), null);
});

test("before Fajr the open window is last night's Isha", () => {
    const window = windowAt(LONDON, new Date('2026-12-18T12:00:00Z'));
    const beforeFajr = new Date(window[0].instants.Fajr.getTime() - 30 * 60_000);
    assert.equal(openPrayerWindow(window, beforeFajr), 'Isha');
});

test('window boundaries are exact: the next prayer opens on its own instant', () => {
    const window = windowAt(LONDON, new Date('2026-12-18T12:00:00Z'));
    const i = window[0].instants;
    assert.equal(openPrayerWindow(window, new Date(i.Asr.getTime() - 1)), 'Dhuhr');
    assert.equal(openPrayerWindow(window, i.Asr), 'Asr');
    assert.equal(openPrayerWindow(window, new Date(i.Sunrise.getTime() - 1)), 'Fajr');
    assert.equal(openPrayerWindow(window, i.Sunrise), null);
});

test('at most one window is open at a time, even where Isha crosses midnight', () => {
    const now = new Date('2027-06-21T14:00:00Z'); // Reykjavik afternoon
    assert.equal(openPrayerWindow(windowAt(REYKJAVIK, now), now), 'Dhuhr');
});

test('no window data gives null rather than a guess', () => {
    assert.equal(openPrayerWindow(null, new Date()), null);
    assert.equal(openPrayerWindow([], new Date()), null);
});

// ─── deadlineWarnings ───────────────────────────────────────────────────────────

test('a logged prayer gets no deadline warning', () => {
    // London, 18 Dec 2026, 14:30 with Asr already logged.
    const now = new Date('2026-12-18T14:30:00Z');
    const window = windowAt(LONDON, now);
    assert.equal(openPrayerWindow(window, now), 'Asr');

    const unlogged = deadlineWarnings(window, new Set(), now, 10).map(w => w.prayer);
    assert.ok(unlogged.includes('Asr'));

    const logged = deadlineWarnings(window, new Set(['Asr']), now, 10).map(w => w.prayer);
    assert.ok(!logged.includes('Asr'));
    assert.ok(logged.includes('Maghrib'));
});

test('each warning lands exactly ten minutes before that window closes', () => {
    const window = windowAt(LONDON, new Date('2026-12-18T12:00:00Z'));
    const i = window[0].instants;
    const early = new Date(i.Fajr.getTime() - 60_000);
    const byPrayer = Object.fromEntries(deadlineWarnings(window, new Set(), early, 10).map(w => [w.prayer, w.at]));
    assert.equal(byPrayer.Fajr.getTime(), i.Sunrise.getTime() - 600_000);
    assert.equal(byPrayer.Dhuhr.getTime(), i.Asr.getTime() - 600_000);
    assert.equal(byPrayer.Asr.getTime(), i.Maghrib.getTime() - 600_000);
    assert.equal(byPrayer.Maghrib.getTime(), i.Isha.getTime() - 600_000);
});

test('warnings whose moment has passed are dropped, and Isha never gets one', () => {
    const window = windowAt(LONDON, new Date('2026-12-18T12:00:00Z'));
    const i = window[0].instants;
    const lateAsr = new Date(i.Maghrib.getTime() - 5 * 60_000); // inside the last ten minutes
    assert.deepEqual(deadlineWarnings(window, new Set(), lateAsr, 10).map(w => w.prayer), ['Maghrib']);
    const night = new Date(i.Isha.getTime() + 60_000);
    assert.deepEqual(deadlineWarnings(window, new Set(), night, 10), []);
});

test('manual city abroad: warnings are instants, independent of the device zone', () => {
    const now = new Date('2026-12-18T15:00:00Z'); // 10:00 in New York
    const window = windowAt(NEW_YORK, now);
    const dhuhr = deadlineWarnings(window, new Set(), now, 10).find(w => w.prayer === 'Dhuhr')!;
    assert.equal(dhuhr.at.getTime(), window[0].instants.Asr.getTime() - 600_000);
    assert.ok(dhuhr.at.getTime() > now.getTime());
});

test('all four logged, or no window, schedules nothing', () => {
    const now = new Date('2026-12-18T05:00:00Z');
    const window = windowAt(LONDON, now);
    assert.deepEqual(deadlineWarnings(window, new Set(PRAYER_ORDER), now, 10), []);
    assert.deepEqual(deadlineWarnings(null, new Set(), now, 10), []);
});
