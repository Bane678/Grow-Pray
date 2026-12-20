import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayLabel, reminderDay, trialEndsOn, trialReminderAt, trialReminderText } from './trialReminder.ts';

const at = (iso: string) => Date.parse(iso);

test('a trial started today ends 14 days later', () => {
  const end = trialEndsOn(at('2026-12-20T21:00:00'), 14);
  assert.equal(dayLabel(end), '3 January');
});

test('the reminder comes on day 12 of a 14 day trial', () => {
  assert.equal(reminderDay(14), 12);
  assert.equal(reminderDay(3), 1);
  assert.equal(reminderDay(1), 1);
});

test('the reminder is two days before the store end date', () => {
  const r = trialReminderAt('2027-01-03T21:00:00Z', at('2026-12-20T21:00:00Z'));
  assert.equal(r?.toISOString(), '2027-01-01T21:00:00.000Z');
});

test('no reminder when the moment has passed or is too close', () => {
  assert.equal(trialReminderAt('2027-01-03T21:00:00Z', at('2027-01-02T00:00:00Z')), null);
  assert.equal(trialReminderAt('2027-01-03T21:00:00Z', at('2027-01-01T20:30:00Z')), null);
  assert.equal(trialReminderAt(null, 0), null);
  assert.equal(trialReminderAt('not a date', 0), null);
});

test('the reminder names the day Premium carries on from', () => {
  const t = trialReminderText('2027-01-03T12:00:00Z');
  assert.equal(t.title, 'Your free trial ends in 2 days');
  assert.match(t.body, /from 3 January\./);
});
