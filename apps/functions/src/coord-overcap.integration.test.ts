import { expect, it } from 'vitest';
import { NUMBER_KEYS, coordOvercapGet, coordOvercapList } from './coord-overcap';
import { REQUESTS, UNIT_PATH, coordWorld, seedLedger, seedRequest } from './coord-world.fakes';
import { personOf } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const list = (w: ApiWorld, extra: Record<string, unknown> = {}) =>
  coordOvercapList('tok', { unitPath: UNIT_PATH, state: 'pending', ...extra }, w.rt);
const get = (w: ApiWorld, id = 'r1') =>
  coordOvercapGet('tok', { requestPath: `${REQUESTS}/${id}` }, w.rt);

function oneRequest() {
  const w = coordWorld();
  seedRequest(w, 'r1');
  seedLedger(w, 'w1', { u1: 600 });
  return w;
}

it('[R-API-032] overcap.list: shows the worker’s name, the exam and course, and this unit’s numbers', async () => {
  const w = oneRequest();
  const out = await list(w);
  expect(out.nextAfter).toBeNull();
  const row = out.rows[0] as Record<string, unknown>;
  expect(row).toMatchObject({
    id: 'r1',
    requestPath: `${REQUESTS}/r1`,
    personId: 'w1',
    displayName: 'Name w1',
    examTitle: 'midterm',
    courseCode: 'CS 101',
    state: 'pending',
    needsOtherCoordinator: false,
  });
  // Wed 2027-03-10: the week starts Monday 2027-03-08 00:00 in Los Angeles.
  expect(row['numbers']).toEqual({
    weekStart: '2027-03-08T08:00:00.000Z',
    allocatedMinutes: 600,
    proctoringMinutes: 90,
    limitMinutes: 1200,
    maxGradingMinutes: 600,
    approvable: true,
  });
});

it('[R-API-036] overcap.get: numbers have exactly the six keys, and with hours in two units only this unit’s minutes show', async () => {
  const w = oneRequest();
  seedLedger(w, 'w1', { u1: 300, u2: 800 }, [
    { unitId: 'u1', minutes: 50 },
    { unitId: 'u2', minutes: 100 },
  ]);
  const row = (await get(w)) as unknown as { numbers: Record<string, unknown> };
  expect(Object.keys(row.numbers)).toEqual([...NUMBER_KEYS]);
  expect(row.numbers['allocatedMinutes']).toBe(300);
  expect(row.numbers['proctoringMinutes']).toBe(50 + 90);
  const total = 300 + 800 + 150 + 90;
  const values = Object.values(row.numbers);
  for (const hidden of [total, 800, 100, 1100, 1190]) expect(values).not.toContain(hidden);
  const text = JSON.stringify(row);
  expect(text).not.toMatch(/u2|allocatedByUnit|workMinutes|totalMinutes/);
});

it('[R-API-044] overcap.list: approvable is false, with the unit’s grading too low to cover the cut', async () => {
  const w = oneRequest();
  seedLedger(w, 'w1', { u1: 20, u2: 1150 });
  const row = (await list(w)).rows[0] as unknown as { numbers: Record<string, unknown> };
  expect(row.numbers).toMatchObject({
    allocatedMinutes: 20,
    maxGradingMinutes: 0,
    approvable: false,
  });
});

it('[R-API-032] overcap.get: after a decision between list and get, get shows the decided state and the current numbers', async () => {
  const w = oneRequest();
  const first = (await list(w)).rows[0] as unknown as {
    state: string;
    numbers: { approvable: boolean };
  };
  expect([first.state, first.numbers.approvable]).toEqual(['pending', true]);
  seedRequest(w, 'r1', 'w1', { state: 'declined', version: 2, decidedBy: 'a1' });
  seedLedger(w, 'w1', { u1: 20, u2: 1150 });
  const row = (await get(w)) as unknown as {
    state: string;
    version: number;
    numbers: { approvable: boolean };
  };
  expect([row.state, row.version, row.numbers.approvable]).toEqual(['declined', 2, false]);
});

it('[R-API-032] overcap.get: the over-20 week is the Mon–Sun workweek even when it spans a month end', async () => {
  const w = coordWorld();
  // Thu 2027-04-01 10:00 PDT; its week runs Mon 2027-03-29 (PDT, UTC-7) to Sun 2027-04-04.
  const startsAt = '2027-04-01T17:00:00.000Z';
  w.store.seed(`${UNIT_PATH}/events/e1/slots/s1`, {
    ...w.store.at(`${UNIT_PATH}/events/e1/slots/s1`),
    startsAt,
  });
  seedRequest(w, 'r1', 'w1', { weekKey: '2027-W13' });
  seedLedger(w, 'w1', { u1: 500 }, [{ unitId: 'u1', minutes: 60 }], '2027-W13');
  const row = (await get(w)) as unknown as { numbers: Record<string, unknown> };
  expect(row.numbers).toMatchObject({
    weekStart: '2027-03-29T07:00:00.000Z',
    allocatedMinutes: 500,
    proctoringMinutes: 150,
  });
});

it('[R-API-041] overcap.list: a person with no name shows ISA plus 4 characters of their ID, 6 when two would match, and never an email', async () => {
  const w = coordWorld(['p-aaaa1234', 'p-bbbb1234', 'p-cccc9999', 'p-dddd0001']);
  const doc = (pid: string, over: object) =>
    w.store.seed(personOf(pid), { status: 'active', ...over });
  doc('p-aaaa1234', {});
  doc('p-bbbb1234', {});
  doc('p-cccc9999', {});
  doc('p-dddd0001', { displayName: 'ana.lopez@x.test' });
  for (const [i, pid] of ['p-aaaa1234', 'p-bbbb1234', 'p-cccc9999', 'p-dddd0001'].entries()) {
    seedRequest(w, `r${i}`, pid);
    seedLedger(w, pid, { u1: 600 });
  }
  const names = (await list(w)).rows.map(
    (r) => (r as unknown as { displayName: string }).displayName,
  );
  expect(names.sort()).toEqual(['ISA 0001', 'ISA 9999', 'ISA aa1234', 'ISA bb1234']);
  for (const n of names) expect(n).not.toContain('@');
});
