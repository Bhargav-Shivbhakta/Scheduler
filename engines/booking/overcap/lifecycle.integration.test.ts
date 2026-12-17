import { expect, it } from 'vitest';
import { ctxOf, DAY, errorOf, ledgerOf, NOW, START, trailDocs, UNIT_PATH } from '../testing.fakes';
import { confirmOverCap } from './confirm';
import { decideOverCap } from './decide';
import { sweepOverCapRequests } from './sweep';
import { withdrawOverCap } from './withdraw';
import { ADMIN, APPROVE, ask, bookingDoc, doc, overWorld } from './testing.fakes';

const w1 = ctxOf('w1');
const types = (w: ReturnType<typeof overWorld>) => trailDocs(w.store).events.map((e) => e['type']);

// withdrawing a request
it('[R-HRS-020] the worker takes back an open request: the slot reopens, nothing else is touched', async () => {
  const w = overWorld();
  const r = await ask(w);
  const done = await withdrawOverCap(w1, r.requestPath, w.runtime);
  expect(done).toMatchObject({ state: 'withdrawn', version: 2 });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open', holdUntil: null });
  expect(w.store.at(`${r.slotPath}/private/requestHold`)).toBeUndefined();
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [], assignments: [] });
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.withdrawn', 'slot.reopened']));
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  const again = await withdrawOverCap(w1, r.requestPath, w.runtime);
  expect(again).toMatchObject({ state: 'withdrawn', version: 2 });
});

it('only the worker can withdraw it, and a decided request cannot be withdrawn', async () => {
  const w = overWorld();
  const r = await ask(w);
  expect((await errorOf(withdrawOverCap(ctxOf('w2'), r.requestPath, w.runtime))).code).toBe(
    'NOT_AUTHORIZED',
  );
  expect((await errorOf(withdrawOverCap(ADMIN, r.requestPath, w.runtime))).code).toBe(
    'NOT_AUTHORIZED',
  );
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  expect((await errorOf(withdrawOverCap(w1, r.requestPath, w.runtime))).code).toBe(
    'REQUEST_NOT_PENDING',
  );
  expect((await errorOf(withdrawOverCap(w1, 'orgs/o1/units/u1', w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
});

it('a request that had already run out ends as expired instead of withdrawn', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.clock = NOW + DAY;
  expect((await errorOf(withdrawOverCap(w1, r.requestPath, w.runtime))).code).toBe(
    'REQUEST_EXPIRED',
  );
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'expired', decidedBy: null });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open', holdUntil: null });
});

// confirming again (the cut grew)
it('[R-HRS-056] the worker reconfirms the new maximum and the coordinator can then approve', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 1150 },
    workMinutes: 30,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e9/slots/s1', unitId: 'u1', minutes: 30 }],
    version: 1,
  });
  const reason = { reasonCode: 'other', otherCampusJob: 'yes' } as const;
  const first = await errorOf(confirmOverCap(w1, r.requestPath, reason, w.runtime));
  expect(first).toMatchObject({
    code: 'NEEDS_HOUR_REASON',
    details: { maxGradingMinutes: 1080 },
  });
  const input = { ...reason, textVersion: 'worker-v2', maxGradingMinutes: 1080 };
  expect(await confirmOverCap(w1, r.requestPath, input, w.runtime)).toMatchObject({
    state: 'pending',
    version: 2,
  });
  expect(doc(w, r.requestPath)).toMatchObject({
    confirmedMaxGradingMinutes: 1080,
    reasonCode: 'no_grading_assigned',
    otherCampusJob: 'no',
  });
  expect(types(w)).toContain('overcap.reconfirmed');
  expect((await decideOverCap(ADMIN, r.requestPath, APPROVE, 2, w.runtime)).state).toBe('approved');
});

it('refuses a closed or expired request, and a switch that is off', async () => {
  const w = overWorld();
  const r = await ask(w);
  const input = {
    reasonCode: 'other',
    otherCampusJob: 'no',
    textVersion: 'worker-v2',
    maxGradingMinutes: 1110,
  };
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: false });
  expect((await errorOf(confirmOverCap(w1, r.requestPath, input, w.runtime))).code).toBe(
    'HOUR_CAP_SOFT',
  );
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: true });
  w.clock = NOW + DAY;
  expect((await errorOf(confirmOverCap(w1, r.requestPath, input, w.runtime))).code).toBe(
    'REQUEST_EXPIRED',
  );
  expect((await errorOf(confirmOverCap(w1, r.requestPath, input, w.runtime))).code).toBe(
    'REQUEST_NOT_PENDING',
  );
});

// the expiry job
it('[R-HRS-060] ends a request at its expiry, reopens its slot and tells both sides; a repeat does nothing', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.clock = NOW + DAY - 1;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ expired: 0 });
  w.clock = NOW + DAY;
  const out = await sweepOverCapRequests(UNIT_PATH, w.runtime);
  expect(out).toEqual({ expired: 1, reminded: 0, failed: [], next: null });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'expired' });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open', holdUntil: null });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.expired', 'slot.reopened']));
  const commits = w.store.commits.length;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ expired: 0 });
  expect(w.store.commits.length).toBe(commits);
});

it('sends the coordinator one reminder at the halfway point and not again', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.clock = NOW + DAY / 2 - 1;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ reminded: 0 });
  w.clock = NOW + DAY / 2;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ reminded: 1 });
  expect(doc(w, r.requestPath)).toMatchObject({ reminderSent: true, state: 'pending' });
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ reminded: 0 });
  expect(types(w).filter((t) => t === 'overcap.reminder')).toHaveLength(1);
});

it('sends the reminder at exactly half of a short window, not a millisecond earlier', async () => {
  const w = overWorld();
  w.clock = START - 25 * 3_600_000; // the window is exactly 60 minutes: asked 25 h ahead, ends 24 h ahead
  await ask(w);
  w.clock += 30 * 60_000 - 1;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ reminded: 0 });
  w.clock += 1;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ reminded: 1 });
});

it('works through pages: a full page returns where to continue, and bad pages are refused', async () => {
  const w = overWorld({ workers: ['w1', 'w2'], slots: 2, grades: { w2: 1150 } });
  await ask(w, 'w1');
  await ask(w, 'w2');
  const first = await sweepOverCapRequests(UNIT_PATH, w.runtime, { limit: 1 });
  expect(first.next).toMatchObject({ pending: expect.any(String) });
  const second = await sweepOverCapRequests(UNIT_PATH, w.runtime, {
    limit: 1,
    after: first.next ?? {},
  });
  expect(second.next).toMatchObject({ pending: expect.any(String) });
  const last = await sweepOverCapRequests(UNIT_PATH, w.runtime, {
    limit: 5,
    after: second.next ?? {},
  });
  expect(last.next).toBeNull();
  for (const bad of [{ limit: 0 }, { limit: 101 }, { after: { pending: '../x' } }])
    expect((await errorOf(sweepOverCapRequests(UNIT_PATH, w.runtime, bad))).code).toBe(
      'INVALID_INPUT',
    );
  expect((await errorOf(sweepOverCapRequests('orgs/o1', w.runtime))).code).toBe('INVALID_INPUT');
});

it('[R-HRS-060] a request the job cannot handle is reported and the rest are still expired', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed(`${UNIT_PATH}/overcapRequests/aaa`, { state: 'pending' }); // sorts first and cannot be read
  w.clock = NOW + DAY;
  const out = await sweepOverCapRequests(UNIT_PATH, w.runtime);
  expect(out).toMatchObject({
    expired: 1,
    failed: [{ path: `${UNIT_PATH}/overcapRequests/aaa`, code: 'RECORD_INVALID' }],
  });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'expired' });
});

it('[R-HRS-060] an error without a code is reported as a plain error and does not stop the job', async () => {
  const w = overWorld();
  await ask(w);
  let calls = 0;
  const runtime = {
    ...w.runtime,
    transact: <T>(fn: Parameters<typeof w.runtime.transact<T>>[0]) => {
      calls += 1;
      if (calls === 2) throw new Error('boom'); // the first request's own transaction
      return w.runtime.transact(fn);
    },
  };
  const out = await sweepOverCapRequests(UNIT_PATH, runtime);
  expect(out.failed).toMatchObject([{ code: 'ERROR' }]);
});
