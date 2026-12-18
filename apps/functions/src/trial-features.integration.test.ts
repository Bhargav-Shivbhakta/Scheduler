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
