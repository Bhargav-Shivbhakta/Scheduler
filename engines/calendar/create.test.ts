import { expect, it } from 'vitest';
import { createEvent } from './create';
import {
  DAY,
  HOUR,
  OFFERING,
  START,
  admin,
  codeOf,
  foreignHost,
  host,
  isoOf,
  makeWorld,
  otherHost,
  otherUnitHost,
  post,
  run,
  worker,
} from './testing.fakes';
import type { EventDoc } from './types';

const create = (w: ReturnType<typeof makeWorld>, input: unknown, who = host) =>
  run(w, () => createEvent(who, input, w.deps));

it('[R-EXM-001] a host posts an event more than 7 days ahead; it waits closed and unlocked', async () => {
  const w = makeWorld();
  const { path, event } = await create(w, post());
  expect(event).toMatchObject({
    status: 'scheduled',
    lockedAt: null,
    version: 1,
    shortNotice: false,
  });
  expect(event.lockAt).toBe(isoOf(START - 7 * DAY));
  expect(w.store.at<EventDoc>(path)?.requiredSlots).toBe(2);
  expect(w.slots.named('createSlots')[0]?.args[1]).toBe(2);
  expect(w.slots.named('openSlots')).toHaveLength(0);
  expect(w.store.at(`${path}/slots/s1`)).toMatchObject({ state: 'closed' });
  expect(w.store.at(`${path}/slots/s2`)).toMatchObject({ state: 'closed' });
  expect(w.store.at(`${path}/slots/s3`)).toBeUndefined();
});

it('[R-EXM-007] any number of events per offering is allowed, including a fourth midterm', async () => {
  const w = makeWorld();
  for (let i = 0; i < 5; i++) await create(w, post({ kind: 'midterm' }));
  expect(
    w.store.paths(`orgs/orgA/units/u1/events/`).filter((p) => !p.includes('/slots/')),
  ).toHaveLength(5);
});

it('[R-EXM-009] [R-EXM-003] a short-notice post locks at once, opens its slots in the same transaction and says so', async () => {
  const w = makeWorld();
  w.clock = START - 3 * DAY;
  const { path, event } = await create(w, post());
  expect(event).toMatchObject({ status: 'locked', shortNotice: true, version: 1 });
  expect(event.lockedAt).toBe(isoOf(w.clock));
  expect(w.slots.named('openSlots')).toHaveLength(0);
  expect(w.slots.named('createSlots')[0]?.args[3]).toBe('open');
  expect(w.store.at(`${path}/slots/s1`)).toMatchObject({ state: 'open' });
  expect(w.store.at(`${path}/slots/s2`)).toMatchObject({ state: 'open' });
  const types = w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p)?.['type']);
  expect(types.sort()).toEqual(['event.created', 'event.locked']);
  expect(w.store.at<EventDoc>(path)?.status).toBe('locked');
});

it('[R-EXM-011] alerts are marked sent for every threshold already passed, and only those', async () => {
  const w = makeWorld();
  w.clock = START - 30 * HOUR;
  expect((await create(w, post())).event.alertsSent).toEqual([72, 48]);
  w.clock = START - 100 * HOUR;
  expect((await create(w, post())).event.alertsSent).toEqual([]);
  w.clock = START - 10 * HOUR;
  expect((await create(w, post())).event.alertsSent).toEqual([72, 48, 24]);
});

it('[R-EXM-001] an event whose start has passed is refused', async () => {
  const w = makeWorld();
  w.clock = START + HOUR;
  expect(await codeOf(create(w, post()))).toBe('INVALID_INPUT');
});

it('[R-STF-007] hosts are not counted: required slots follow the head count, whoever the hosts are', async () => {
  const w = makeWorld();
  const { event } = await create(w, post({ extraSlots: 1 }));
  expect(event.hostIds).toEqual(['ph1', 'ph2']);
  expect(event.requiredSlots).toBe(3);
});

it('[R-EXM-008] time, room and length come from the offering unless the host gives them', async () => {
  const w = makeWorld();
  const { event } = await create(w, {
    ...post(),
    startsAt: undefined,
    endsAt: undefined,
    locationIds: undefined,
  });
  expect(event.startsAt).toBe('2027-02-24T18:00:00.000Z'); // the next Wednesday, 10:00 PST
  expect(event.locationIds).toEqual(['room1']);
  expect(Date.parse(event.endsAt) - Date.parse(event.startsAt)).toBe(75 * 60_000);
  const own = await create(w, post({ locationIds: ['roomX', 'roomY'] }));
  expect(own.event.locationIds).toEqual(['roomX', 'roomY']);
});

it('only a host of the offering may post; other roles, hosts, units and organizations are refused', async () => {
  const w = makeWorld();
  for (const who of [worker, admin, otherHost, otherUnitHost, foreignHost])
    expect(await codeOf(create(w, post(), who))).toBe('NOT_AUTHORIZED');
  expect(w.store.paths('orgs/orgA/units/u1/events/')).toHaveLength(0);
});

it('fails closed on every bad input', async () => {
  const w = makeWorld();
  const bad: Record<string, unknown>[] = [
    { extraSlots: -1 },
    { extraSlots: 21 },
    { extraSlots: 1.5 },
    { kind: 'Midterm' },
    { kind: 5 },
    { inPerson: 'yes' },
    { locationIds: [] },
    { locationIds: ['a', 'a'] },
    { locationIds: [5] },
    { startsAt: '2027-03-10 18:00' },
    { endsAt: isoOf(START - HOUR) },
    { endsAt: isoOf(START + 2 * DAY) },
    { endsAt: undefined },
    { startsAt: undefined },
    { offeringPath: 'orgs/orgA/units/u1/offerings/../x' },
    { extra: 1 },
  ];
  for (const b of bad) expect(await codeOf(create(w, post(b)))).toBe('INVALID_INPUT');
  for (const raw of [null, [], 'x', 5]) expect(await codeOf(create(w, raw))).toBe('INVALID_INPUT');
});

it('refuses a missing offering, policy or time zone, and an offering with no room or meeting time', async () => {
  const w = makeWorld();
  w.store.docs.delete(OFFERING);
  expect(await codeOf(create(w, post()))).toBe('INVALID_INPUT');
  const v = makeWorld();
  v.store.seed(OFFERING, { hostIds: ['ph1'], pattern: [], locationId: null, enrollment: 50 });
  expect(await codeOf(create(v, post({ locationIds: undefined })))).toBe('INVALID_INPUT');
  expect(await codeOf(create(v, post({ startsAt: undefined, endsAt: undefined })))).toBe(
    'INVALID_INPUT',
  );
  const p = makeWorld();
  p.store.docs.delete('orgs/orgA/units/u1/policies/current');
  expect(await codeOf(create(p, post()))).toBe('INVALID_INPUT');
  const z = makeWorld();
  z.store.seed('orgs/orgA/public/profile', { name: 'x' });
  expect(await codeOf(create(z, post()))).toBe('INVALID_INPUT');
  z.store.seed('orgs/orgA/public/profile', { timezone: 'Mars/Base' });
  expect(await codeOf(create(z, post()))).toBe('INVALID_INPUT');
});

it('refuses a broken offering record and an empty head count', async () => {
  const w = makeWorld();
  w.store.seed(OFFERING, { hostIds: ['ph1'], pattern: [], locationId: 5, enrollment: 50 });
  expect(await codeOf(create(w, post()))).toBe('INVALID_INPUT');
  w.store.seed(OFFERING, { hostIds: ['ph1'], pattern: [], locationId: 'r', enrollment: 0 });
  expect(await codeOf(create(w, post()))).toBe('INVALID_INPUT');
});

it('a failing slot port leaves nothing written', async () => {
  const w = makeWorld();
  w.slots.failOn = 'createSlots';
  await expect(create(w, post())).rejects.toThrow('slot port failed');
  expect(w.store.paths('orgs/orgA/units/u1/events/')).toHaveLength(0);
  expect(w.store.paths('orgs/orgA/audit/')).toHaveLength(0);
});

it('[R-EXM-034] [R-EXM-009] at exactly lockAt == now the event is short notice, locked, slots open', async () => {
  const w = makeWorld();
  w.clock = START - 7 * DAY;
  const { path, event } = await create(w, post());
  expect(event).toMatchObject({ shortNotice: true, status: 'locked', lockAt: isoOf(w.clock) });
  expect(w.store.at(`${path}/slots/s1`)).toMatchObject({ state: 'open' });
  w.clock = START - 7 * DAY - 1;
  expect((await create(w, post())).event).toMatchObject({
    shortNotice: false,
    status: 'scheduled',
  });
});
