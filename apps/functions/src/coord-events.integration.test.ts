import { expect, it } from 'vitest';
import { EVENTS_PAGE, MAX_RANGE_DAYS, eventsListUnit } from './coord-events';
import {
  ADMIN,
  DAY,
  ORG,
  UNIT_PATH,
  asTrial,
  auditOf,
  coordWorld,
  failure,
} from './coord-world.fakes';
import { START, eventDoc, iso, slotDoc, slotPath } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const FROM = iso(START - 30 * DAY);
const TO = iso(START + 30 * DAY);
const list = (w: ApiWorld, extra: Record<string, unknown> = {}) =>
  eventsListUnit('tok', { unitPath: UNIT_PATH, from: FROM, to: TO, ...extra }, w.rt);

it('[R-API-033] events.listUnit: the unit’s exams with state, times, rooms and slot counts, and no worker names', async () => {
  const w = coordWorld();
  w.store.seed(slotPath(1), { ...slotDoc(), state: 'assigned' });
  const out = await list(w);
  expect(out.nextCursor).toBeNull();
  expect(out.events).toEqual([
    {
      eventPath: `${UNIT_PATH}/events/e1`,
      title: 'midterm',
      courseCode: 'CS 101',
      startsAt: iso(START),
      endsAt: iso(START + 3_600_000),
      state: 'locked',
      rooms: ['GMCS 333'],
      requiredSlots: 2,
      filledSlots: 1,
      canEdit: true,
    },
  ]);
  expect(JSON.stringify(out)).not.toContain('Name w1');
  expect(JSON.stringify(out)).not.toContain('assigneeId');
});

it('[R-API-033] events.listUnit: draft, locked, frozen and cancelled states', async () => {
  const w = coordWorld();
  const at = (id: string, status: string, startsAt: number) =>
    w.store.seed(
      `${UNIT_PATH}/events/${id}`,
      eventDoc({ status, startsAt: iso(startsAt), endsAt: iso(startsAt + 3_600_000) }),
    );
  at('e2', 'scheduled', START + DAY);
  at('e3', 'cancelled', START + 2 * DAY);
  w.clock = START - 10 * 60_000; // inside the 30 minute check-in window of e1
  const out = await list(w);
  expect(out.events.map((e) => [e.eventPath.split('/').pop(), e.state, e.canEdit])).toEqual([
    ['e1', 'frozen', false],
    ['e2', 'draft', true],
    ['e3', 'cancelled', false],
  ]);
});

it('[R-API-033] events.listUnit: refuses a range over 120 days, and from after to, audited as refused', async () => {
  const w = coordWorld();
  const long = iso(Date.parse(FROM) + (MAX_RANGE_DAYS + 1) * DAY);
  expect((await failure(list(w, { to: long }))).message).toBe('The request is not valid.');
  expect((await failure(list(w, { from: TO, to: FROM }))).code).toBe('INVALID_INPUT');
  expect((await failure(list(w, { from: 'soon' }))).code).toBe('INVALID_INPUT');
  const exact = iso(Date.parse(FROM) + MAX_RANGE_DAYS * DAY);
  expect((await list(w, { to: exact })).events).toHaveLength(1);
  expect(auditOf(w).filter((a) => a['reason'] === 'INVALID_INPUT')).toHaveLength(3);
});

it('[R-API-042] events.listUnit: an empty range is an empty page with a null cursor', async () => {
  const w = coordWorld();
  const out = await list(w, { from: iso(START + 5 * DAY), to: iso(START + 9 * DAY) });
  expect(out).toEqual({ events: [], nextCursor: null });
});

it('[R-API-042] events.listUnit: pages of 50 continue after the cursor with no duplicates, including events that start together', async () => {
  const w = coordWorld();
  for (let i = 0; i < 120; i += 1) {
    const startsAt = iso(START + Math.floor(i / 3) * DAY);
    w.store.seed(
      `${UNIT_PATH}/events/x${String(i).padStart(3, '0')}`,
      eventDoc({ startsAt, endsAt: startsAt }),
    );
  }
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const out = await list(w, {
      to: iso(START + 60 * DAY),
      ...(cursor === null ? {} : { cursor }),
    });
    expect(out.events.length).toBeLessThanOrEqual(EVENTS_PAGE);
    seen.push(...out.events.map((e) => e.eventPath));
    cursor = out.nextCursor;
  } while (cursor !== null);
  expect(seen).toHaveLength(121);
  expect(new Set(seen).size).toBe(121);
});

it('[R-API-042] events.listUnit: a cursor from another unit is INVALID_INPUT and audited as refused', async () => {
  const w = coordWorld();
  for (let i = 0; i < 60; i += 1)
    w.store.seed(`${UNIT_PATH}/events/x${String(i).padStart(3, '0')}`, eventDoc());
  const first = await list(w);
  w.ctx = { ...ADMIN, units: { u1: ['unit_admin'], u2: ['unit_admin'] } };
  const other = eventsListUnit(
    'tok',
    { unitPath: `orgs/${ORG}/units/u2`, from: FROM, to: TO, cursor: first.nextCursor },
    w.rt,
  );
  expect((await failure(other)).code).toBe('INVALID_INPUT');
  expect(auditOf(w).filter((a) => a['reason'] === 'INVALID_INPUT')).toHaveLength(1);
});

it('[R-API-035] events.listUnit: writes an ordinary audit read entry naming the unit and no one', async () => {
  const w = coordWorld();
  await list(w);
  const entry = auditOf(w).find((a) => a['action'] === 'events.listed');
  expect(entry).toMatchObject({ actorId: 'a1', target: UNIT_PATH });
  expect(entry?.['subjectIds']).toBeUndefined();
});

it('[R-API-038] events.listUnit: hosts, org admins and other units are refused and audited; a trial org still works', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'h1', oa: false, units: { u1: ['host'] } };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
  w.ctx = { orgId: ORG, pid: 'o9', oa: true, units: {} };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
  expect(auditOf(w).filter((a) => a['action'] === 'read.denied')).toHaveLength(2);
  asTrial(w);
  w.ctx = ADMIN;
  expect((await list(w)).events).toHaveLength(1);
});

it('[R-API-039] events.listUnit: a records-only session is refused', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: {}, recordsOnly: true };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
});
