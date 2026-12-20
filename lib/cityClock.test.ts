import test from 'node:test';
import assert from 'node:assert/strict';
import { cityClockGap, cityClockMessage, utcOffsetMinutes } from './prayerCalc.ts';

const winter = new Date('2026-12-20T15:00:00Z');
const summer = new Date('2026-07-01T12:00:00Z');

test('reads the clock of a time zone, summer time included', () => {
  assert.equal(utcOffsetMinutes(winter, 'Europe/London'), 0);
  assert.equal(utcOffsetMinutes(summer, 'Europe/London'), 60);
  assert.equal(utcOffsetMinutes(winter, 'Africa/Cairo'), 120);
  assert.equal(utcOffsetMinutes(winter, 'Asia/Kolkata'), 330);
  assert.equal(utcOffsetMinutes(winter, 'America/New_York'), -300);
  assert.equal(utcOffsetMinutes(winter), -winter.getTimezoneOffset());
});

test('a phone in London cannot use Cairo or New York', () => {
  assert.equal(cityClockGap({ lng: 31.2, timezone: 'Africa/Cairo' }, winter, 0), 120);
  assert.equal(cityClockGap({ lng: -74, timezone: 'America/New_York' }, winter, 0), -300);
});

test('a city on the same clock as the phone is fine, in summer and winter', () => {
  assert.equal(cityClockGap({ lng: -1.9, timezone: 'Europe/London' }, winter, 0), 0);
  assert.equal(cityClockGap({ lng: -1.9, timezone: 'Europe/London' }, summer, 60), 0);
  // A traveller in Cairo: the phone has moved to Cairo's clock too.
  assert.equal(cityClockGap({ lng: 31.2, timezone: 'Africa/Cairo' }, winter, 120), 0);
});

test('without the zone, only a clear gap from longitude counts', () => {
  assert.equal(cityClockGap({ lng: 31.2 }, winter, 0), 120);   // Cairo, phone in London
  assert.equal(cityClockGap({ lng: -3.7 }, winter, 60), 0);    // Madrid, phone in Madrid
  assert.equal(cityClockGap({ lng: -1.9 }, winter, 0), 0);     // Birmingham
});

test('says how far out the city is, in plain words', () => {
  assert.match(cityClockMessage('Cairo', 120), /^Cairo's clock is 2 hours ahead of your phone's\. /);
  assert.match(cityClockMessage('Delhi', -330), /^Delhi's clock is 5 hours 30 minutes behind your phone's\. /);
  assert.match(cityClockMessage('Paris', 60), /is 1 hour ahead/);
});
