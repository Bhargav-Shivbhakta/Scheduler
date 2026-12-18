import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { T, codeOf, trialRuntime } from './trial-handlers.fakes';
import { slotsClaim } from './booking-handlers';
import { slotsClaim as slotsClaimWeb } from './api-claim';
import {
  overCapConfirm,
  overCapDecide,
  overCapGet,
  overCapList,
  overCapRequest,
  overCapSwitch,
  overCapWithdraw,
} from './overcap-handlers';
import { reportsHours, reportsWeeklySummaryCsv } from './reports-handlers';
import * as importHandlers from './import-handlers';
import * as overcapHandlers from './overcap-handlers';
import * as reportsHandlers from './reports-handlers';

let rt: MemoryRuntime;
const NO = 'permission-denied:NOT_AUTHORIZED';
// The refusal comes before any booking or report work, so the stub is never reached.
const stub = () =>
  ({ identity: rt, booking: {}, report: {}, store: {}, newId: () => 'x' }) as never;

beforeEach(() => {
  rt = trialRuntime();
});

it('[R-PRV-032] every over-20 callable is refused in a trial org, for a worker, a unit admin and the owner switch', async () => {
  const unit = 'orgs/orgT/units/u1';
  const calls = [
    overCapRequest('tIsa', { eventPath: `${unit}/events/e1` }, stub()),
    overCapConfirm('tIsa', { requestPath: `${unit}/overcapRequests/r1` }, stub()),
    overCapWithdraw('tIsa', { requestPath: `${unit}/overcapRequests/r1` }, stub()),
    overCapDecide(
      'tCoord',
      { requestPath: `${unit}/overcapRequests/r1`, decision: 'approve', version: 1 },
      stub(),
    ),
    overCapGet('tCoord', { requestPath: `${unit}/overcapRequests/r1` }, stub()),
    overCapList('tCoord', { unitPath: unit }, stub()),
    overCapSwitch('tOwner', { orgId: 'orgT', enabled: true }, stub()),
  ];
  for (const c of calls) expect(await codeOf(c)).toBe(NO);
});

it('[R-PRV-032] CSV export is refused in a trial org, and a non-trial org is not refused by this guard', async () => {
  expect(await codeOf(reportsWeeklySummaryCsv('tCoord', {}, stub()))).toBe(NO);
  rt.put(T, { ...(rt.docs.get(T) as object), kind: 'standard' });
  expect(await codeOf(reportsWeeklySummaryCsv('tCoord', {}, stub()))).not.toBe(NO);
});

it('[R-PRV-032] a claim in a trial org is refused while surveys, the Score or over-20 requests are switched on, and passes the guard when all are off', async () => {
  const org = rt.docs.get(T) as object;
  const claim = () =>
    codeOf(slotsClaim('tIsa', { slotPath: `${T}/units/u1/events/e1/slots/s1` }, stub()));
  for (const flag of ['surveysEnabled', 'scoreEnabled', 'overCapRequestsEnabled']) {
    rt.put(T, { ...org, [flag]: true });
    expect(await claim()).toBe(NO);
    expect(
      await codeOf(slotsClaimWeb('tIsa', { eventPath: `${T}/units/u1/events/e1` }, stub())),
    ).toBe(NO);
  }
  rt.put(T, org);
  expect(await claim()).not.toBe(NO);
});

it('[R-PRV-032] the unit hours CSV (reports.hours) is refused in a trial org; the organization totals form is not refused by this guard', async () => {
  const unitPath = 'orgs/orgT/units/u1';
  expect(await codeOf(reportsHours('tCoord', { unitPath }, stub()))).toBe(NO);
  expect(await codeOf(reportsHours('tCoord', { orgPath: 'orgs/orgT' }, stub()))).not.toBe(NO);
  rt.put(T, { ...(rt.docs.get(T) as object), kind: 'standard' });
  expect(await codeOf(reportsHours('tCoord', { unitPath }, stub()))).not.toBe(NO);
});

type Callable = (who: string, data: unknown, rt: never) => Promise<unknown>;

/** Every callable a handler module exports, found from the module itself, so a new one is covered. */
const callablesOf = (mod: Record<string, unknown>, prefix: string): [string, Callable][] =>
  Object.entries(mod).filter(
    (e): e is [string, Callable] => e[0].startsWith(prefix) && typeof e[1] === 'function',
  );

it('[R-IMP-030] every imports.* callable exported by the handlers is refused in a trial org, for a coordinator and the owner, before anything is read', async () => {
  const all = callablesOf(importHandlers, 'imports');
  expect(all.length).toBeGreaterThanOrEqual(8);
  for (const [name, fn] of all)
    for (const who of ['tCoord', 'tOwner'])
      expect(await codeOf(fn(who, {}, { identity: rt, imports: {} } as never)), name).toBe(NO);
});

it('[R-PRV-032] every over-20 callable exported by the handlers is refused in a trial org even when the org record says over-20 requests are on', async () => {
  rt.put(T, { ...(rt.docs.get(T) as object), overCapRequestsEnabled: true });
  const all = callablesOf(overcapHandlers, 'overCap');
  expect(all.length).toBeGreaterThanOrEqual(7);
  const key: Record<string, string> = {
    overCapRequest: 'eventPath',
    overCapList: 'unitPath',
  };
  for (const [name, fn] of all) {
    const arg =
      name === 'overCapSwitch'
        ? { orgId: 'orgT', enabled: true }
        : {
            [key[name] ?? 'requestPath']: 'orgs/orgT/units/u1/overcapRequests/r1',
            ...(name === 'overCapDecide' ? { decision: 'approve', version: 1 } : {}),
          };
    const who = name === 'overCapSwitch' ? 'tOwner' : 'tCoord';
    expect(await codeOf(fn(who, arg, stub())), name).toBe(NO);
  }
});

it('[R-PRV-032] every callable of reports.* that returns a file is refused in a trial org', async () => {
  const files = callablesOf(reportsHandlers, 'reports').filter(([n]) => /Csv$/.test(n));
  expect(files.map(([n]) => n)).toContain('reportsWeeklySummaryCsv');
  for (const [name, fn] of files) expect(await codeOf(fn('tCoord', {}, stub())), name).toBe(NO);
});
