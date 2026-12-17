import { expect, it } from 'vitest';
import { cancelQueued, enqueue } from './enqueue';
import { cleanMessage } from './message';
import { EVENT, ORG, World } from './testing.ports.fakes';
import type { OutboxDoc } from './types';

const msg = (extra: Record<string, unknown> = {}) => ({
  eventId: EVENT,
  kind: 'unfilled_72',
  recipientId: 'pw1',
  unitId: 'u1',
  data: { path: `orgs/${ORG}/units/u1/events/${EVENT}` },
  ...extra,
});
const ID = `orgs/${ORG}/outbox/e1_unfilled_72_pw1`;

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
}

it('[R-NOT-015] writes a queued message under {eventId}_{kind}_{recipient}', async () => {
  const w = new World();
  const out = await w.run((tx) => enqueue(tx, ORG, msg(), w));
  expect(out).toBe('queued');
  const doc = w.store.at<OutboxDoc>(ID) as OutboxDoc;
  expect(doc).toMatchObject({
    status: 'queued',
    channels: ['push', 'email'],
    delivered: [],
    attempts: 0,
    leaseUntil: null,
    sendAfter: w.now().toISOString(),
    startsAt: null,
  });
});

it('[R-NOT-015] queuing the same message again changes nothing', async () => {
  const w = new World();
  await w.run((tx) => enqueue(tx, ORG, msg(), w));
  w.store.seed(ID, { ...(w.store.at(ID) as object), status: 'sent' });
  const again = await w.run((tx) => enqueue(tx, ORG, msg(), w));
  expect(again).toBe('exists');
  expect((w.store.at(ID) as OutboxDoc).status).toBe('sent');
});

it('refuses another message that maps to a used ID', async () => {
  const w = new World();
  w.store.seed(ID, { eventId: 'x', kind: 'unfilled_72', recipientId: 'pw1', status: 'queued' });
  expect(await code(w.run((tx) => enqueue(tx, ORG, msg(), w)))).toBe('RECORD_INVALID');
});

it('keeps an email-only template to email', async () => {
  const w = new World();
  const m = msg({ kind: 'host_unfilled_24' });
  await w.run((tx) => enqueue(tx, ORG, m, w));
  const doc = w.store.at<OutboxDoc>(`orgs/${ORG}/outbox/e1_host_unfilled_24_pw1`) as OutboxDoc;
  expect(doc.channels).toEqual(['email']);
});

it('keeps the start time and send time it is given', async () => {
  const w = new World();
  const later = '2027-03-10T20:00:00.000Z';
  await w.run((tx) => enqueue(tx, ORG, msg({ startsAt: later, sendAfter: later }), w));
  expect(w.store.at<OutboxDoc>(ID)).toMatchObject({ startsAt: later, sendAfter: later });
});

const bad: [string, unknown][] = [
  ['not an object', 'x'],
  ['an array', []],
  ['null', null],
  ['unknown kind', msg({ kind: 'survey_due' })],
  ['kind not a string', msg({ kind: 7 })],
  ['bad recipient', msg({ recipientId: 'a/b' })],
  ['missing recipient', msg({ recipientId: undefined })],
  ['bad event ID', msg({ eventId: '' })],
  ['bad unit', msg({ unitId: 'a b' })],
  ['data not an object', msg({ data: 'x' })],
  ['data an array', msg({ data: [] })],
  ['data null', msg({ data: null })],
  ['unknown data key', msg({ data: { path: 'a/b', name: 'Ada' } })],
  ['missing data key', msg({ data: {} })],
  ['value with spaces (a name)', msg({ data: { path: 'Ada Lovelace' } })],
  ['value too long', msg({ data: { path: 'a'.repeat(201) } })],
  ['negative number', msg({ kind: 'weekly_summary', data: { weekKey: -1 } })],
  ['fractional number', msg({ kind: 'weekly_summary', data: { weekKey: 1.5 } })],
  ['NaN', msg({ kind: 'weekly_summary', data: { weekKey: NaN } })],
  ['huge number', msg({ kind: 'weekly_summary', data: { weekKey: 2_000_000 } })],
  ['object value', msg({ data: { path: { a: 1 } } })],
  ['start not ISO', msg({ startsAt: 'tomorrow' })],
  ['start not UTC', msg({ startsAt: '2027-03-10T10:00:00+02:00' })],
  ['start impossible', msg({ startsAt: '2027-13-45T10:00:00Z' })],
  ['send time a number', msg({ sendAfter: 5 })],
];
it.each(bad)('refuses %s', async (_name, input) => {
  const w = new World();
  expect(await code(w.run((tx) => enqueue(tx, ORG, input as never, w)))).toBe('INVALID_INPUT');
  expect(w.store.paths(`orgs/${ORG}/outbox/`)).toEqual([]);
});

it('refuses a bad organization ID', async () => {
  const w = new World();
  expect(await code(w.run((tx) => enqueue(tx, 'a/b', msg(), w)))).toBe('INVALID_INPUT');
});

it('accepts a whole number and copies the data once', () => {
  let reads = 0;
  const data = {
    get weekKey() {
      reads += 1;
      return 5;
    },
  };
  const out = cleanMessage(msg({ kind: 'weekly_summary', data }));
  expect(out.data).toEqual({ weekKey: 5 });
  expect(reads).toBe(1);
});

const match = {
  eventId: EVENT,
  kinds: ['unfilled_72', 'unfilled_48'],
  recipientIds: ['pw1', 'pw2'],
};

it('cancels only queued messages by their IDs', async () => {
  const w = new World();
  for (const [kind, who] of [
    ['unfilled_72', 'pw1'],
    ['unfilled_48', 'pw1'],
    ['unfilled_72', 'pw2'],
  ])
    await w.run((tx) => enqueue(tx, ORG, msg({ kind, recipientId: who }), w));
  const sending = `orgs/${ORG}/outbox/e1_unfilled_48_pw1`;
  w.store.seed(sending, { ...(w.store.at(sending) as object), status: 'sending' });
  const n = await w.run((tx) => cancelQueued(tx, ORG, match, w));
  expect(n).toBe(2);
  expect((w.store.at(ID) as OutboxDoc).status).toBe('cancelled');
  expect((w.store.at(sending) as OutboxDoc).status).toBe('sending');
});

it('skips a message that does not exist', async () => {
  const w = new World();
  expect(await w.run((tx) => cancelQueued(tx, ORG, match, w))).toBe(0);
});

const badMatch: [string, unknown][] = [
  ['unknown kind', { ...match, kinds: ['nope'] }],
  ['no kinds', { ...match, kinds: [] }],
  ['no recipients', { ...match, recipientIds: [] }],
  [
    'too many',
    { ...match, kinds: Array(11).fill('unfilled_72'), recipientIds: Array(11).fill('p') },
  ],
  ['bad event', { ...match, eventId: 'a/b' }],
  ['bad recipient', { ...match, recipientIds: ['a/b'] }],
];
it.each(badMatch)('refuses %s', async (_n, m) => {
  const w = new World();
  expect(await code(w.run((tx) => cancelQueued(tx, ORG, m as never, w)))).toBe('INVALID_INPUT');
});

it('refuses a saved address that is not a text address', async () => {
  const w = new World();
  const base = { eventId: 'e1', kind: 'removal_notice', recipientId: 'pw1', unitId: 'u1' };
  const data = {
    unitId: 'u1',
    endedOn: '2027-03-01T00:00:00.000Z',
    termId: 'current',
    source: 'sr1',
  };
  for (const emailSnapshot of [7, 'no at sign', 'a b@c.d']) {
    await expect(
      w.run((tx) => enqueue(tx, ORG, { ...base, data, emailSnapshot } as never, w)),
    ).rejects.toThrow('address');
  }
});
