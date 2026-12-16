import { expect, it } from 'vitest';
import { addBusyBlock, removeBusyBlock, MAX_BUSY_BLOCKS } from './busy';
import {
  ORG,
  START,
  admin,
  codeOf,
  host,
  makeWorld,
  run,
  worker,
  type World,
} from './testing.fakes';
import type { BusyDoc } from './types';

const ME = `orgs/${ORG}/people/pw1`;
const weekly = { kind: 'weekly', isoWeekday: 2, startMinute: 540, endMinute: 600 };
const once = { kind: 'once', startsAt: START, endsAt: START + 3_600_000 };
const add = (w: World, pattern: unknown, personPath: unknown = ME, who = worker) =>
  run(w, () => addBusyBlock(who, { personPath, pattern }, w.deps));
const remove = (w: World, id: unknown, personPath: unknown = ME, who = worker) =>
  run(w, () => removeBusyBlock(who, { personPath, id }, w.deps));
const blocks = (w: World) => w.store.paths(`${ME}/busyBlocks/`);

it('saves a weekly block, replaces the booking-record busy list and writes audit and event together', async () => {
  const w = makeWorld();
  const out = await add(w, weekly);
  expect(out.warning).toBeNull();
  expect(w.store.at<BusyDoc>(out.path)).toMatchObject({
    source: 'self',
    pattern: weekly,
    updatedBy: 'pw1',
  });
  expect(w.bookings.replaced).toEqual([{ personPath: ME, patterns: [weekly] }]);
  expect(w.bookings.lastQuery).toEqual({ block: weekly, zone: 'America/Los_Angeles' });
  const actions = w.store.paths(`orgs/${ORG}/audit/`).map((p) => w.store.at(p));
  expect(actions[0]).toMatchObject({ action: 'busy.added', subjectIds: ['pw1'] });
  expect(w.store.paths(`orgs/${ORG}/domainEvents/`)).toHaveLength(1);
});

it('[R-CLM-023] a block that overlaps a held slot is still saved, and the result lists those slots', async () => {
  const w = makeWorld();
  w.bookings.held = [`orgs/${ORG}/units/u1/events/e1/slots/s1`];
  const out = await add(w, once);
  expect(out.warning).toEqual({ slotPaths: [`orgs/${ORG}/units/u1/events/e1/slots/s1`] });
  expect(blocks(w)).toHaveLength(1);
});

it('[R-CLM-023] no overlap, no warning; and slot paths of another organization are refused', async () => {
  const w = makeWorld();
  expect((await add(w, once)).warning).toBeNull();
  w.bookings.held = ['orgs/orgB/units/u1/events/e1/slots/s1'];
  expect(await codeOf(add(w, weekly))).toBe('INVALID_INPUT');
  expect(blocks(w)).toHaveLength(1);
});

it('keeps earlier blocks in the replaced list (roster and self sources together)', async () => {
  const w = makeWorld();
  w.store.seed(`${ME}/busyBlocks/r1`, { source: 'roster', pattern: once });
  await add(w, weekly);
  expect(w.bookings.replaced[0]?.patterns).toEqual([once, weekly]);
});

it('only the worker on their own path: other paths, other roles and other organizations are refused', async () => {
  const w = makeWorld();
  expect(await codeOf(add(w, weekly, `orgs/${ORG}/people/pw2`))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(add(w, weekly, `orgs/orgB/people/pw1`))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(add(w, weekly, 5))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(add(w, weekly, ME, { ...host, pid: 'pw1' }))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(add(w, weekly, ME, { ...admin, pid: 'pw1' }))).toBe('NOT_AUTHORIZED');
  expect(blocks(w)).toHaveLength(0);
});

it('validates the pattern (T-17), the request and the limits', async () => {
  const w = makeWorld();
  const bad = [
    { kind: 'weekly', isoWeekday: 8, startMinute: 0, endMinute: 10 },
    { kind: 'weekly', isoWeekday: 1, startMinute: 60, endMinute: 60 },
    { kind: 'once', startsAt: START, endsAt: START },
    { kind: 'daily' },
    { ...weekly, note: 'x' },
    { ...once, extra: 1 },
    null,
    'x',
  ];
  for (const b of bad) expect(await codeOf(add(w, b))).toBe('INVALID_INPUT');
  expect(await codeOf(run(w, () => addBusyBlock(worker, { personPath: ME }, w.deps)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(run(w, () => addBusyBlock(worker, { pattern: weekly }, w.deps)))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await codeOf(run(w, () => addBusyBlock(worker, { pattern: weekly, x: 1 }, w.deps)))).toBe(
    'INVALID_INPUT',
  );
  for (let i = 0; i < MAX_BUSY_BLOCKS; i++)
    w.store.seed(`${ME}/busyBlocks/b${i}`, { source: 'roster', pattern: once });
  expect(await codeOf(add(w, weekly))).toBe('INVALID_INPUT');
});

it('a failing booking port leaves no block, audit entry or event', async () => {
  const w = makeWorld();
  w.bookings.replaceOwnBusy = () => Promise.reject(new Error('booking failed'));
  await expect(add(w, weekly)).rejects.toThrow('booking failed');
  expect(blocks(w)).toHaveLength(0);
  expect(w.store.paths(`orgs/${ORG}/audit/`)).toHaveLength(0);
});

it('removes a self block and replaces the busy list with what is left', async () => {
  const w = makeWorld();
  w.store.seed(`${ME}/busyBlocks/r1`, { source: 'roster', pattern: once });
  const { id } = await add(w, weekly);
  w.bookings.replaced.length = 0;
  await remove(w, id);
  expect(blocks(w)).toEqual([`${ME}/busyBlocks/r1`]);
  expect(w.bookings.replaced).toEqual([{ personPath: ME, patterns: [once] }]);
  const last = w.store.paths(`orgs/${ORG}/audit/`).map((p) => w.store.at(p)?.['action']);
  expect(last).toContain('busy.removed');
});

it('a block from the roster cannot be removed; a missing one and bad input are refused', async () => {
  const w = makeWorld();
  w.store.seed(`${ME}/busyBlocks/r1`, { source: 'roster', pattern: once });
  expect(await codeOf(remove(w, 'r1'))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(remove(w, 'nope'))).toBe('INVALID_INPUT');
  expect(await codeOf(remove(w, '../x'))).toBe('INVALID_INPUT');
  expect(await codeOf(remove(w, 'r1', `orgs/${ORG}/people/pw2`))).toBe('NOT_AUTHORIZED');
  expect(blocks(w)).toHaveLength(1);
});

it('[R-CLM-031] a one-off block is at most 14 days long and must end in the future', async () => {
  const w = makeWorld();
  const day = 86_400_000;
  const okLen = { kind: 'once', startsAt: START, endsAt: START + 14 * day };
  expect(await codeOf(add(w, okLen))).toBe('OK');
  expect(await codeOf(add(w, { ...okLen, endsAt: START + 14 * day + 1 }))).toBe('INVALID_INPUT');
  const past = { kind: 'once', startsAt: w.clock - 3_600_000, endsAt: w.clock };
  expect(await codeOf(add(w, past))).toBe('INVALID_INPUT');
  expect(await codeOf(add(w, { ...past, endsAt: w.clock + 1 }))).toBe('OK');
});
