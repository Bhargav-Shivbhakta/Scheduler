import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_FAILURES,
  NOTICE_HOUR,
  closeExpiredJob,
  endingNoticeJob,
  hourIn,
  welcomeJob,
} from './access-jobs';
import { UNIT, accessWorld, audits, outbox, putWorker } from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

const NOW = new Date('2026-01-05T10:00:00.000Z');
const now = () => NOW;
const ENDED = { startsAt: '2025-12-01T08:00:00.000Z', endsAt: '2026-01-05T08:00:00.000Z' };
let w: AccessWorld;
beforeEach(() => {
  w = accessWorld();
});
afterEach(() => vi.restoreAllMocks());

describe('close job (1/2)', () => {
  it('[R-ACC-035] closes ended access, keeps the record, audits it and emits person.removed', async () => {
    const path = putWorker(w, 'p1', ENDED);
    putWorker(w, 'p2', { ...ENDED, endsAt: '2026-01-06T08:00:00.000Z' });
    const report = await closeExpiredJob(w.runtimes, now);
    expect(report).toMatchObject({ closed: 1, failed: 0 });
    expect(w.docs.get(path)).toMatchObject({ active: false, endReason: 'access_ended' });
    expect(audits(w, 'access.ended')).toHaveLength(1);
    const types = [...w.docs]
      .filter(([p]) => p.includes('/domainEvents/'))
      .map(([, d]) => (d as { type: string }).type);
    expect(types).toContain('person.removed');
    expect((w.docs.get(`${UNIT}/memberships/p2`) as { active: boolean }).active).toBe(true);
  });

  it('[R-ACC-035] a second run does nothing: the closed membership is no longer listed', async () => {
    putWorker(w, 'p1', ENDED);
    await closeExpiredJob(w.runtimes, now);
    expect(await closeExpiredJob(w.runtimes, now)).toEqual({
      closed: 0,
      skipped: 0,
      failed: 0,
      blocked: 0,
    });
  });
});

describe('close job (2/2)', () => {
  it('[R-ACC-035] a membership extended after it was listed is skipped, not closed', async () => {
    const path = putWorker(w, 'p1', ENDED);
    const source = {
      ...w.runtimes.source,
      ended: async (...a: Parameters<typeof w.runtimes.source.ended>) => {
        const rows = await w.runtimes.source.ended(...a);
        const m = w.docs.get(path) as { workerAccess: object };
        w.rt.put(path, {
          ...m,
          workerAccess: { ...m.workerAccess, endsAt: '2026-02-01T08:00:00.000Z' },
        });
        return rows;
      },
    };
    const report = await closeExpiredJob({ ...w.runtimes, source }, now);
    expect(report).toMatchObject({ closed: 0, skipped: 1 });
    expect((w.docs.get(path) as { active: boolean }).active).toBe(true);
  });

  it('[R-ACC-035] [R-ACC-030] a poisoned membership never stops the run, is counted, and is blocked after 3 failures with an alert naming no one', async () => {
    const alerts = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    putWorker(w, 'bad', { ...ENDED, kind: 'nonsense' });
    const good = putWorker(w, 'good', ENDED);
    const first = await closeExpiredJob(w.runtimes, now);
    expect(first).toMatchObject({ closed: 1, failed: 1 });
    expect((w.docs.get(good) as { active: boolean }).active).toBe(false);
    for (let i = 1; i < MAX_FAILURES; i++) await closeExpiredJob(w.runtimes, now);
    const blocked = await closeExpiredJob(w.runtimes, now);
    expect(blocked).toMatchObject({ failed: 0, blocked: 1 });
    const text = alerts.mock.calls.flat().join(' ');
    expect(text).toContain('access_close_blocked');
    expect(text).not.toMatch(/bad|@a\.test/);
  });
});

describe('7-day notice and welcome (1/2)', () => {
  const near = { startsAt: '2025-12-01T08:00:00.000Z', endsAt: '2026-01-10T08:00:00.000Z' };

  it('[R-NOT-050] nothing goes before 09:00 org time; from then on one worker notice and one count notice per unit', async () => {
    putWorker(w, 'p1', near);
    putWorker(w, 'p2', near);
    expect(await endingNoticeJob(w.runtimes, now)).toMatchObject({ workers: 0 });
    const nine = () => new Date('2026-01-05T17:00:00.000Z');
    const out = await endingNoticeJob(w.runtimes, nine);
    expect(out).toMatchObject({ workers: 2, units: 1, failed: 0 });
    expect(outbox(w, 'access_ending')).toHaveLength(2);
    const admin = outbox(w, 'access_ending_admin');
    expect(admin).toHaveLength(1);
    expect(admin[0]?.[1]).toMatchObject({
      recipientId: 'coordA',
      data: { unitId: 'u1', count: 2 },
    });
  });

  it('[R-NOT-050] a second run the same day sends nothing: the notice goes once per end date', async () => {
    putWorker(w, 'p1', near);
    const nine = () => new Date('2026-01-05T17:00:00.000Z');
    await endingNoticeJob(w.runtimes, nine);
    expect(await endingNoticeJob(w.runtimes, nine)).toMatchObject({ workers: 0 });
    expect(outbox(w, 'access_ending')).toHaveLength(1);
  });

  it('[R-NOT-050] 09:00 is the org-zone hour on the spring-forward and fall-back days', () => {
    const la = 'America/Los_Angeles';
    expect(hourIn(Date.parse('2027-03-14T15:59:00Z'), la)).toBe(NOTICE_HOUR - 1);
    expect(hourIn(Date.parse('2027-03-14T16:00:00Z'), la)).toBe(NOTICE_HOUR);
    expect(hourIn(Date.parse('2027-11-07T16:59:00Z'), la)).toBe(NOTICE_HOUR - 1);
    expect(hourIn(Date.parse('2027-11-07T17:00:00Z'), la)).toBe(NOTICE_HOUR);
  });
});

describe('7-day notice and welcome (2/2)', () => {
  it('[R-NOT-050] the welcome goes once to a temporary proctor whose access began, never to a regular ISA', async () => {
    const start = { startsAt: '2026-01-05T08:00:00.000Z', endsAt: '2026-01-20T08:00:00.000Z' };
    putWorker(w, 'p1', start);
    putWorker(w, 'p2', { ...start, kind: 'term' });
    await welcomeJob(w.runtimes, now);
    await welcomeJob(w.runtimes, now);
    expect(outbox(w, 'access_welcome')).toHaveLength(1);
  });
});
