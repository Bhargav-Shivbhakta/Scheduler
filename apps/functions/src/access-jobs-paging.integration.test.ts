import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeExpiredJob, endingNoticeJob } from './access-jobs';
import { UNIT, accessWorld, outbox, putWorker } from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

const NOW = new Date('2026-01-05T17:00:00.000Z');
const now = () => NOW;
const start = '2025-12-01T08:00:00.000Z';
const at = (n: number) => `2026-01-04T08:${String(n % 60).padStart(2, '0')}:00.000Z`;
let w: AccessWorld;
beforeEach(() => {
  w = accessWorld();
});
afterEach(() => vi.restoreAllMocks());

describe('close job paging (T-77)', () => {
  it('[R-ACC-035] more than 100 blocked rows ahead of a due row never stall the run: it still closes and emits person.removed', async () => {
    for (let i = 0; i < 150; i++) {
      putWorker(w, `b${i}`, { startsAt: start, endsAt: at(i) });
      w.rt.put(`${UNIT}/accessCloseFailures/b${i}`, { count: 3 });
    }
    const due = putWorker(w, 'due', { startsAt: start, endsAt: '2026-01-05T08:00:00.000Z' });
    const report = await closeExpiredJob(w.runtimes, now);
    expect(report).toMatchObject({ closed: 1, blocked: 150 });
    expect(w.docs.get(due)).toMatchObject({ active: false });
    const types = [...w.docs]
      .filter(([p]) => p.includes('/domainEvents/'))
      .map(([, d]) => (d as { type: string }).type);
    expect(types).toContain('person.removed');
  });

  it('[R-ACC-035] a host and worker person whose worker role already closed is not listed again', async () => {
    for (let i = 0; i < 120; i++) {
      const path = putWorker(w, `h${i}`, { startsAt: start, endsAt: at(i) });
      const m = w.docs.get(path) as object;
      w.rt.put(path, { ...m, roles: ['host'] });
    }
    const due = putWorker(w, 'due', { startsAt: start, endsAt: '2026-01-05T08:00:00.000Z' });
    const listed = await w.runtimes.source.ended(NOW.toISOString(), 200);
    expect(listed.rows.map((r) => r.personId)).toEqual(['due']);
    expect(await closeExpiredJob(w.runtimes, now)).toMatchObject({ closed: 1, skipped: 0 });
    expect(w.docs.get(due)).toMatchObject({ active: false });
  });
});

describe('7-day notice paging (T-77)', () => {
  it('[R-NOT-050] every due row gets its notice, past the first page and past already-notified rows', async () => {
    const endsAt = '2026-01-10T08:00:00.000Z';
    for (let i = 0; i < 250; i++)
      putWorker(w, `n${i}`, { startsAt: start, endsAt, noticeSentFor: i < 120 ? endsAt : null });
    const out = await endingNoticeJob(w.runtimes, now);
    expect(out).toMatchObject({ workers: 130, failed: 0 });
    expect(outbox(w, 'access_ending')).toHaveLength(130);
  });
});
