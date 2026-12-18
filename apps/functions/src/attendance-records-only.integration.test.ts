import { expect, it } from 'vitest';
import { recordNoCheckIn } from '@scheduler/engine-attendance';
import { slotsClaim } from './api-claim';
import * as h from './attendance-handlers';
import * as win from './attendance-handlers-window';
import { END, EVENT_PATH, START, makeApi } from './api-world.fakes';

const ALLOWED = ['attendanceContest', 'attendanceContestLate'];
const CHECKIN = 'orgs/o1/units/u1/checkins/e1_w1';
const LATE = 'orgs/o1/units/u1/checkins/e1_w2';
const keys = { load: () => Promise.reject(new Error('not used')) };
const min = (n: number) => new Date(START + n * 60_000).toISOString();
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { code: string }).code;
  }
  return 'none';
};

const WINDOW = {
  eventId: 'e1',
  unitId: 'u1',
  opensAt: min(-15),
  closesAt: min(10),
  extended: false,
  extendedAt: null,
  firstCodeShownAt: min(-5),
  firstHostConfirmAt: null,
  state: 'closed',
  openNotified: true,
  hostIds: ['h1'],
  updatedAt: min(0),
  updatedBy: 'system',
};

/** w1 has a no-show record and w2 a late mark; the session is then the 30-day records-only one. */
async function recordsOnlyWorld() {
  const w = makeApi();
  await slotsClaim('t', { eventPath: EVENT_PATH }, w.rt);
  w.store.seed('orgs/o1/units/u1/checkinWindows/e1', WINDOW);
  w.clock = END + 15 * 60_000;
  await recordNoCheckIn(w.rt.booking, EVENT_PATH, 'w1');
  w.store.seed(LATE, {
    eventId: 'e1',
    personId: 'w2',
    unitId: 'u1',
    hostIds: ['h1'],
    status: 'present',
    method: 'code',
    at: min(12),
    late: true,
    hostConfirmedAt: null,
    confirmedBy: null,
    reasonCode: null,
    firstCodeShownAt: null,
    contest: null,
    correction: null,
    updatedAt: min(12),
    updatedBy: 'system',
  });
  w.clock += 60_000;
  return { w, rt: { ...w.rt, keys } };
}
// Roles are given on purpose: only the records-only guard can be what refuses (checklist 61).
const only = (pid: string) => ({
  orgId: 'o1',
  pid,
  oa: false,
  units: { u1: ['worker', 'host', 'unit_admin'] },
  recordsOnly: true,
});

it('[R-ACC-038] a records-only session can contest its own record, audited, and can change nothing else in attendance', async () => {
  const { w, rt } = await recordsOnlyWorld();
  w.ctx = only('w1') as never;
  const out = await h.attendanceContest('t', { checkinPath: CHECKIN, reason: 'was_present' }, rt);
  expect(out.checkinPath).toBe(CHECKIN);
  const audited = w.store.paths('orgs/o1/audit/').map((p) => JSON.stringify(w.store.at(p)));
  expect(audited.some((a) => a.includes('attendance.contested'))).toBe(true);
  w.ctx = only('w2') as never;
  await win.attendanceContestLate(
    't',
    { checkinPath: LATE, reasonCode: 'arrived_before_start' },
    rt,
  );
  expect(JSON.stringify(w.store.at(LATE))).toContain('lateContest');
  // Every exported attendance callable but the two own-record contests, found by name, so a
  // handler added later is covered without anyone remembering to list it (checklist 66).
  const handlers = Object.entries({ ...h, ...win }).filter(
    ([name]) =>
      name.startsWith('attendance') && !ALLOWED.includes(name) && name !== 'attendanceCallableCode',
  ) as [string, (t: string, d: unknown, r: typeof rt) => Promise<unknown>][];
  expect(handlers.length).toBeGreaterThanOrEqual(13);
  for (const [name, fn] of handlers)
    expect([name, await failure(fn('t', {}, rt))]).toEqual([name, 'NOT_AUTHORIZED']);
});
