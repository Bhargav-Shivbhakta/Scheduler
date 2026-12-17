import type { BookingRuntime } from '@scheduler/engine-booking';
import { expect, it } from 'vitest';
import type { BookingRuntimes } from './booking-handlers';
import { bookingCallableCode } from './booking-handlers';
import { BookingError } from '@scheduler/engine-booking';
import {
  overCapConfirm,
  overCapDecide,
  overCapGet,
  overCapList,
  overCapRequest,
  overCapSwitch,
  overCapWithdraw,
  sweepOverCap,
} from './overcap-handlers';

const UNIT = 'orgs/o1/units/u1';
const REQUEST = `${UNIT}/overcapRequests/r1`;
const ctx = { orgId: 'o1', pid: 'p1', oa: false, units: { u1: ['worker', 'unit_admin'] } };

/** A booking runtime that records which document the engine reads first, then stops. */
function probe() {
  const calls: string[] = [];
  const runtime = {
    transact: (fn: (d: unknown) => Promise<unknown>) =>
      fn({
        tx: {
          get: (p: string) => {
            calls.push(p);
            return Promise.reject(new Error('stop'));
          },
          list: (p: string) => {
            calls.push(p);
            return Promise.reject(new Error('stop'));
          },
          listPage: (p: string) => {
            calls.push(p);
            return Promise.reject(new Error('stop'));
          },
        },
        auditTx: undefined,
        now: () => new Date(0),
        newId: () => 'x',
      }),
    snapshot: () => Promise.reject(new Error('stop')),
    isContention: () => false,
    sleep: () => Promise.resolve(),
    random: () => 0.5,
  } as unknown as BookingRuntime;
  const rt = {
    identity: { transact: () => Promise.resolve(ctx) },
    booking: runtime,
  } as unknown as BookingRuntimes;
  return { rt, calls };
}

it('refuse a request without its one path field, before touching anything', async () => {
  const { rt, calls } = probe();
  const bad = [undefined, {}, [], { requestPath: 5 }];
  for (const data of bad) {
    await expect(overCapRequest('t', data, rt)).rejects.toThrow('The request is not valid.');
    await expect(overCapConfirm('t', data, rt)).rejects.toThrow('The request is not valid.');
    await expect(overCapWithdraw('t', data, rt)).rejects.toThrow('The request is not valid.');
    await expect(overCapDecide('t', data, rt)).rejects.toThrow('The request is not valid.');
    await expect(overCapGet('t', data, rt)).rejects.toThrow('The request is not valid.');
    await expect(overCapList('t', data, rt)).rejects.toThrow('The request is not valid.');
  }
  expect(calls).toEqual([]);
});

it('refuse extra fields on withdraw, get and decide', async () => {
  const { rt } = probe();
  const extra = { requestPath: REQUEST, x: 1 };
  await expect(overCapWithdraw('t', extra, rt)).rejects.toThrow('The request is not valid.');
  await expect(overCapGet('t', extra, rt)).rejects.toThrow('The request is not valid.');
  const half = { requestPath: REQUEST, decision: { kind: 'decline' } };
  await expect(overCapDecide('t', half, rt)).rejects.toThrow('The request is not valid.');
});

it('pass a valid request to the engine, which reads the request or event first', async () => {
  const a = probe();
  await expect(overCapWithdraw('t', { requestPath: REQUEST }, a.rt)).rejects.toThrow();
  expect(a.calls[0]).toBe(REQUEST);
  const b = probe();
  await expect(overCapGet('t', { requestPath: REQUEST }, b.rt)).rejects.toThrow();
  const c = probe();
  const decision = { kind: 'decline', reason: 'staffing' };
  await expect(
    overCapDecide('t', { requestPath: REQUEST, decision, version: 1 }, c.rt),
  ).rejects.toThrow();
  const d = probe();
  await expect(
    overCapConfirm('t', { requestPath: REQUEST, textVersion: 'x' }, d.rt),
  ).rejects.toThrow();
  const e = probe();
  await expect(
    overCapRequest('t', { eventPath: `${UNIT}/events/e1`, textVersion: 'x' }, e.rt),
  ).rejects.toThrow();
  const f = probe();
  await expect(overCapList('t', { unitPath: UNIT, state: 'pending' }, f.rt)).rejects.toThrow();
});

it('carry the engine’s details to the app, so the screen shows the worker’s own numbers', () => {
  const error = new BookingError('NEEDS_HOUR_REASON', 'Needs a reason.', undefined, {
    maxGradingMinutes: 1110,
  });
  expect(bookingCallableCode(error)).toMatchObject({
    code: 'failed-precondition',
    appCode: 'NEEDS_HOUR_REASON',
    details: { maxGradingMinutes: 1110 },
  });
});

async function* units(...paths: string[]) {
  for (const p of paths) yield p;
}

/** A runtime whose unit listing answers with one open request and whose reads then fail. */
function failing(listFails: boolean) {
  return {
    transact: (fn: (d: unknown) => Promise<unknown>) =>
      fn({
        tx: {
          get: () => Promise.reject(Object.assign(new Error('x'), { code: 'RECORD_INVALID' })),
          listPage: (_p: string, o: { where: { equals: string } }) =>
            listFails
              ? Promise.reject(new Error('stop'))
              : Promise.resolve(o.where.equals === 'pending' ? [{ id: 'r1', data: {} }] : []),
        },
        auditTx: undefined,
        now: () => new Date(0),
        newId: () => 'x',
      }),
    isContention: () => false,
  } as unknown as BookingRuntime;
}

it('[R-HRS-060] sweeps nothing when no unit has an open request', async () => {
  const { rt } = probe();
  const out = await sweepOverCap({ unitsWithOpenRequests: () => units() }, rt.booking);
  expect(out).toEqual({ expired: 0, reminded: 0, failedRequests: 0, failedUnits: 0 });
});

it('[R-HRS-060] a request that fails is logged and skipped, and the next unit is still swept', async () => {
  const logged: string[] = [];
  const source = { unitsWithOpenRequests: () => units(UNIT, 'orgs/o1/units/u2') };
  const out = await sweepOverCap(source, failing(false), (m, d) =>
    logged.push(`${m} ${d['path']}`),
  );
  expect(out).toMatchObject({ failedRequests: 2, failedUnits: 0 });
  expect(logged).toHaveLength(2);
  expect(logged[1]).toContain('u2');
});

it('[R-HRS-060] a unit that fails is logged and skipped, and the next unit is still swept', async () => {
  const logged: string[] = [];
  const source = { unitsWithOpenRequests: () => units(UNIT, 'orgs/o1/units/u2') };
  const out = await sweepOverCap(source, failing(true), (m) => logged.push(m));
  expect(out).toMatchObject({ failedUnits: 2, failedRequests: 0 });
  expect(logged).toEqual(['over-20 sweep: unit failed', 'over-20 sweep: unit failed']);
});

it('refuses a switch request without its organization before touching anything', async () => {
  const { rt, calls } = probe();
  await expect(overCapSwitch('t', { enabled: true }, rt)).rejects.toThrow(
    'The request is not valid.',
  );
  expect(calls).toEqual([]);
});
