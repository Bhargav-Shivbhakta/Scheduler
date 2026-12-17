import { expect, it } from 'vitest';
import { planDelivery } from './delivery';
import { member } from './testing.ports.fakes';
import { TEMPLATES, type Channel, type TemplateKind } from './templates';
import { DEFAULT_PREFS, DEFAULT_QUIET, type OutboxDoc } from './types';

/** Tue 2027-03-09 17:00 UTC = 09:00 Pacific: outside quiet hours. */
const DAY = new Date(Date.UTC(2027, 2, 9, 17));
/** 2027-03-09 08:00 UTC = 00:00 Pacific: inside quiet hours. */
const NIGHT = new Date(Date.UTC(2027, 2, 9, 8));
const doc = (kind: TemplateKind, extra: Partial<OutboxDoc> = {}): OutboxDoc => ({
  eventId: 'e1',
  kind,
  recipientId: 'pw1',
  unitId: 'u1',
  data: {},
  startsAt: null,
  channels: TEMPLATES[kind].channels,
  delivered: [],
  skipped: [],
  status: 'sending',
  sendAfter: '',
  leaseUntil: '',
  attempts: 1,
  createdAt: '',
  updatedAt: '',
  ...extra,
});
const plan = (d: OutboxDoc, over: object = {}) =>
  planDelivery({
    doc: d,
    prefs: DEFAULT_PREFS,
    org: DEFAULT_QUIET,
    timeZone: 'America/Los_Angeles',
    recipient: member(),
    now: DAY,
    ...over,
  });

it('[R-NOT-001] sends email and push for the same message', () => {
  expect(plan(doc('unfilled_72'))).toEqual({ send: ['push', 'email'], skip: [], waitUntil: null });
});

it('[R-NOT-001] sends email even when push is off, and push never replaces email', () => {
  const prefs = { ...DEFAULT_PREFS, push: false };
  expect(plan(doc('unfilled_72'), { prefs })).toEqual({
    send: ['email'],
    skip: ['push'],
    waitUntil: null,
  });
  const none = member({ pushTokens: [] });
  expect(plan(doc('unfilled_72'), { recipient: none }).send).toEqual(['email']);
});

it('[R-NOT-009] skips a muted kind on every channel', () => {
  const prefs = { ...DEFAULT_PREFS, mutedKinds: ['slots_open' as const] };
  expect(plan(doc('slots_open'), { prefs })).toEqual({
    send: [],
    skip: ['push', 'email'],
    waitUntil: null,
  });
});

it('[R-NOT-009] skips the weekly summary when the digest is off', () => {
  const prefs = { ...DEFAULT_PREFS, digest: 'off' as const };
  expect(plan(doc('weekly_summary'), { prefs }).send).toEqual([]);
  expect(plan(doc('weekly_summary'), { prefs: DEFAULT_PREFS }).send).toEqual(['push', 'email']);
});

it('[R-NOT-009] honours the email switch only for mutable kinds', () => {
  const prefs = { ...DEFAULT_PREFS, email: false };
  expect(plan(doc('slots_open'), { prefs }).skip).toEqual(['email']);
  expect(plan(doc('unfilled_48'), { prefs }).send).toEqual(['push', 'email']);
  expect(plan(doc('shift_changed'), { prefs }).send).toEqual(['push', 'email']);
});

it('skips email when there is no address on record', () => {
  const noMail = member({ email: null });
  expect(plan(doc('unfilled_72'), { recipient: noMail })).toMatchObject({
    send: ['push'],
    skip: ['email'],
  });
});

it('[R-NOT-022] holds both channels of a competitive alert in quiet hours, and only the push of other notices', () => {
  const p = plan(doc('slot_reopened'), { now: NIGHT });
  expect(p.send).toEqual([]);
  expect(p.waitUntil?.toISOString()).toBe('2027-03-09T15:00:00.000Z');
  const own = { ...DEFAULT_PREFS, quietHours: { startMinute: 0, endMinute: 360 } };
  expect(plan(doc('slot_claimed'), { prefs: own, now: NIGHT }).send).toEqual(['email']);
  expect(plan(doc('shift_changed'), { now: NIGHT }).send).toEqual(['push', 'email']);
});

it('plans only the channels still pending', () => {
  const done = doc('unfilled_72', { delivered: ['email'] as Channel[] });
  expect(plan(done).send).toEqual(['push']);
  const skipped = doc('unfilled_72', {
    delivered: ['email'] as Channel[],
    skipped: ['push'] as Channel[],
  });
  expect(plan(skipped)).toEqual({ send: [], skip: [], waitUntil: null });
});

it('lets a personal quiet window hold a non-competitive push', () => {
  const prefs = { ...DEFAULT_PREFS, quietHours: { startMinute: 0, endMinute: 360 } };
  const p = plan(doc('slot_claimed'), { prefs, now: NIGHT });
  expect(p.send).toEqual(['email']);
  expect(p.waitUntil?.toISOString()).toBe('2027-03-09T14:00:00.000Z');
});

it('[R-NOT-022] does not use the personal window for a competitive alert', () => {
  const prefs = { ...DEFAULT_PREFS, quietHours: { startMinute: 0, endMinute: 1439 } };
  expect(plan(doc('unfilled_72'), { prefs }).send).toEqual(['push', 'email']);
});

it('[R-NOT-022] no personal setting lifts the organization window for a competitive alert, on either channel', () => {
  const own = { startMinute: 600, endMinute: 660 };
  for (const quietHours of [null, own]) {
    const p = plan(doc('unfilled_72'), { prefs: { ...DEFAULT_PREFS, quietHours }, now: NIGHT });
    expect(p.send).toEqual([]);
    expect(p.skip).toEqual([]);
    expect(p.waitUntil?.toISOString()).toBe('2027-03-09T15:00:00.000Z');
  }
});
