import { expect, it } from 'vitest';
import { CANCEL_REASONS, CONFIRM_REASONS } from '../types';
import { E2, E3, T0, world } from './host-kit';

const DAY = 86_400_000;
const range = {
  from: new Date(T0 - 5 * DAY).toISOString(),
  to: new Date(T0 + 100 * DAY).toISOString(),
};
const body = (extra: Record<string, unknown> = {}) => ({
  kind: 'midterm',
  startsAt: new Date(T0 + 20 * DAY).toISOString(),
  endsAt: new Date(T0 + 20 * DAY + 2 * 3_600_000).toISOString(),
  locationIds: ['loc1'],
  inPerson: true,
  requestedExtraSlots: 0,
  ...extra,
});

it('[R-UX-064] canEdit follows the exam: posted yes, locked no, check-in open no', async () => {
  const w = world();
  const { events } = await w.call('events.listHosted', range);
  const by = (p: string) => events.find((e) => e.eventPath.endsWith(p));
  expect([by('h4')?.state, by('h4')?.canEdit]).toEqual(['posted', true]);
  expect([by('h2')?.state, by('h2')?.canEdit]).toEqual(['posted', true]);
  expect([by('h3')?.state, by('h3')?.canEdit]).toEqual(['locked', false]);
  expect([by('h1')?.state, by('h1')?.canEdit]).toEqual(['checkin_open', false]);
});

it('[R-UX-064] an exam exactly 7 days out is locked; one second more is still posted', async () => {
  const w = world();
  const rec = w.server.host.events[3];
  if (rec === undefined) throw new Error('seed');
  rec.startsAt = T0 + 7 * DAY;
  expect(
    (await w.call('events.listHosted', range)).events.find((e) => e.eventPath === rec.eventPath)
      ?.state,
  ).toBe('locked');
  rec.startsAt = T0 + 7 * DAY + 1000;
  expect(
    (await w.call('events.listHosted', range)).events.find((e) => e.eventPath === rec.eventPath)
      ?.state,
  ).toBe('posted');
});

it('[R-UX-064] change and cancel: locked is EVENT_LOCKED, from check-in open EVENT_STARTED, a stale version is VERSION_CONFLICT', async () => {
  const w = world();
  expect(await w.code('events.update', { eventPath: E3, version: 1, kind: 'final' })).toBe(
    'EVENT_LOCKED',
  );
  expect(await w.code('events.cancel', { eventPath: E3, version: 1, reasonCode: 'other' })).toBe(
    'EVENT_LOCKED',
  );
  expect(
    await w.code('events.update', {
      eventPath: 'orgs/o1/units/u1/events/h1',
      version: 1,
      kind: 'final',
    }),
  ).toBe('EVENT_STARTED');
  expect(await w.code('events.update', { eventPath: E2, version: 9, kind: 'final' })).toBe(
    'VERSION_CONFLICT',
  );
  const ok = await w.call('events.update', { eventPath: E2, version: 1, kind: 'final' });
  expect(ok.event).toMatchObject({ kind: 'final', version: 2 });
  expect(await w.code('events.update', { eventPath: E2, version: 1, kind: 'quiz' })).toBe(
    'VERSION_CONFLICT',
  );
});

it('[R-UX-064] cancel needs a fixed reason; the cancelled exam is read only', async () => {
  const w = world();
  expect(
    await w.code('events.cancel', { eventPath: E2, version: 1, reasonCode: 'because' as never }),
  ).toBe('INVALID_INPUT');
  expect(
    await w.call('events.cancel', { eventPath: E2, version: 1, reasonCode: 'schedule_change' }),
  ).toEqual({ cancelled: true });
  expect(
    (await w.call('events.listHosted', range)).events.find((e) => e.eventPath === E2)?.state,
  ).toBe('cancelled');
  expect(await w.code('events.update', { eventPath: E2, version: 2, kind: 'quiz' })).toBe(
    'EVENT_STARTED',
  );
  expect(CANCEL_REASONS).toHaveLength(6);
  expect(CONFIRM_REASONS).toEqual(['device_problem', 'code_not_working', 'no_device', 'other']);
});

it('[R-UX-072] post: needs a class of the host, valid times and rooms; the new exam starts at version 1', async () => {
  const w = world();
  const off = 'orgs/o1/units/u1/offerings/cs150';
  const made = await w.call('events.create', { offeringPath: off, ...body() } as never);
  expect(made.event).toMatchObject({
    version: 1,
    state: 'posted',
    canEdit: true,
    courseCode: 'CS 150',
    filled: 0,
  });
  expect(
    await w.code('events.create', {
      offeringPath: 'orgs/o1/units/u1/offerings/zzz',
      ...body(),
    } as never),
  ).toBe('NOT_AUTHORIZED');
  expect(
    await w.code('events.create', {
      offeringPath: off,
      ...body({ endsAt: new Date(T0).toISOString() }),
    } as never),
  ).toBe('INVALID_INPUT');
  expect(
    await w.code('events.create', {
      offeringPath: off,
      ...body({ locationIds: ['nope'] }),
    } as never),
  ).toBe('INVALID_INPUT');
  expect(
    await w.code('events.create', { offeringPath: off, ...body({ kind: 'party' }) } as never),
  ).toBe('INVALID_INPUT');
});

it('[R-UX-072] class meeting and rooms come from the server; no classes means an empty list', async () => {
  const w = world();
  expect((await w.call('offerings.listHosted', {})).offerings[0]?.meeting).toMatchObject({
    weekday: 2,
    startMinute: 540,
  });
  expect(
    (await w.call('locations.list', { unitPath: 'orgs/o1/units/u1' })).locations[0],
  ).toMatchObject({ id: 'loc1' });
  expect(
    (await world({ scenarios: ['hostNoOfferings'] }).call('offerings.listHosted', {})).offerings,
  ).toEqual([]);
  expect(
    (await world({ scenarios: ['hostEmpty'] }).call('events.listHosted', range)).events,
  ).toEqual([]);
});

it('[R-UX-076] a time window across the spring-forward day keeps real minutes', async () => {
  const w = world();
  const rec = w.server.host.events[3];
  if (rec === undefined) throw new Error('seed');
  rec.startsAt = Date.parse('2027-03-14T09:50:00Z');
  rec.endsAt = rec.startsAt + 2 * 3_600_000;
  const e = (
    await w.call('events.listHosted', { from: '2027-03-01T00:00:00Z', to: '2027-03-30T00:00:00Z' })
  ).events[0];
  expect(Date.parse(e?.checkin.opensAt ?? '')).toBe(rec.startsAt - 15 * 60_000);
  expect(Date.parse(e?.checkin.confirmBy ?? '')).toBe(rec.endsAt + 24 * 3_600_000);
});
