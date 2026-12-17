import type { ReportScope } from '@scheduler/engine-reporting';
import { expect, it } from 'vitest';
import { boundOverCapSource } from './reports-overcap-source';
import { NOW, UNIT, unitAdmin } from './reports-test.fakes';

const ISO = (ms: number) => new Date(ms).toISOString();
const request = (over: Record<string, unknown> = {}) => ({
  personId: 'w2',
  unitId: 'u1',
  eventId: 'e1',
  slotPath: `${UNIT}/events/e1/slots/s1`,
  weekKey: '2027-W14',
  requestedMinutes: 150,
  origin: 'claim',
  reasonCode: 'no_grading_assigned',
  state: 'pending',
  workerConfirmed: true,
  confirmedMaxGradingMinutes: 1000,
  confirmationTextVersion: 'worker-v2',
  otherCampusJob: 'no',
  coordinatorConfirmed: false,
  coordinatorTextVersion: null,
  createdAt: ISO(NOW - 3_600_000),
  expiresAt: ISO(NOW + 3_600_000),
  reminderAt: ISO(NOW),
  reminderSent: false,
  decidedBy: null,
  decidedAt: null,
  endReason: null,
  approvedAt: null,
  version: 1,
  ...over,
});

function scopeOf(docs: Record<string, object>, clock: { ms: number }) {
  const audit: object[] = [];
  const scope = {
    tx: {
      listPage: (_col: string, o: { where: { equals: string }; limit: number; afterId?: string }) =>
        Promise.resolve(
          Object.entries(docs)
            .filter(([, d]) => (d as { state: string }).state === o.where.equals)
            .filter(([id]) => o.afterId === undefined || id > o.afterId)
            .slice(0, o.limit)
            .map(([id, data]) => ({ id, data })),
        ),
    },
    auditTx: { create: (_p: string, d: object) => void audit.push(d) },
    now: () => new Date(clock.ms),
    newId: () => `a${audit.length}`,
  } as unknown as ReportScope;
  return { scope, audit };
}
const query = { state: 'pending' as const, limit: 10 };

it('[R-RPT-019] the bound source reads through Booking: rows for this unit, a disclosure naming the worker', async () => {
  const { scope, audit } = scopeOf({ r1: request() }, { ms: NOW });
  const read = await boundOverCapSource.list(unitAdmin, UNIT, query, scope);
  expect(read).toEqual({
    ok: true,
    value: {
      rows: [
        {
          id: 'r1',
          personId: 'w2',
          weekKey: '2027-W14',
          requestedMinutes: 150,
          state: 'pending',
          expiresAt: ISO(NOW + 3_600_000),
        },
      ],
      nextAfter: null,
    },
  });
  expect(audit).toMatchObject([{ action: 'read', subjectIds: ['w2'], purpose: 'review' }]);
});

it('[R-RPT-019] a request past its expiry shows as expired on the bound path, even before a job has run', async () => {
  const clock = { ms: NOW };
  const { scope } = scopeOf({ r1: request() }, clock);
  const states = async () => {
    const r = await boundOverCapSource.list(unitAdmin, UNIT, query, scope);
    return r.ok ? r.value.rows.map((x) => x.state) : [];
  };
  expect(await states()).toEqual(['pending']);
  clock.ms = NOW + 3_600_000 - 1;
  expect(await states()).toEqual(['pending']);
  clock.ms = NOW + 3_600_000;
  expect(await states()).toEqual(['expired']);
});

it('[R-RPT-019] the bound source pages by request ID and refuses a host with a logged refusal', async () => {
  const { scope, audit } = scopeOf({ r1: request(), r2: request() }, { ms: NOW });
  const first = await boundOverCapSource.list(unitAdmin, UNIT, { ...query, limit: 1 }, scope);
  expect(first.ok && first.value.nextAfter).toBe('r1');
  const host = { ...unitAdmin, pid: 'h1', units: { u1: ['host' as const] } };
  const denied = await boundOverCapSource.list(host, UNIT, query, scope);
  expect(denied.ok).toBe(false);
  expect(audit.map((a) => (a as { action: string }).action)).toEqual(['read', 'overcap.refused']);
});

it('[R-RPT-019] a damaged request document fails closed instead of being listed', async () => {
  const { scope } = scopeOf({ r1: request({ weekKey: 5 }) }, { ms: NOW });
  await expect(boundOverCapSource.list(unitAdmin, UNIT, query, scope)).rejects.toMatchObject({
    code: 'RECORD_INVALID',
  });
});
