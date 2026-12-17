import { expect, it } from 'vitest';
import { backoffMs, DEFER_MAX_MS } from './defer';
import { sweepImports } from './cleanup';
import type { JobQuery, JobRef } from './cleanup';
import { startSchedule, worldWithDirectory } from './flow.helpers.fakes';
import type { ImportDeps } from './ports';
import { ORG, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const HOUR = 3_600_000;
const jobKey = (id: string) => `${UNIT_PATH}/imports/${id}`;
const job = (w: World, id: string) => w.db.at<JobDoc>(jobKey(id)) as JobDoc;
const at = (ms: number) => new Date(ms).toISOString();

it('[R-IMP-022] the backoff is one hour, doubling, never more than 24 hours', () => {
  expect([0, 1, 2, 3, 4, 5, 50].map((n) => backoffMs(n) / HOUR)).toEqual([1, 2, 4, 8, 16, 24, 24]);
  expect(DEFER_MAX_MS).toBe(24 * HOUR);
});

/** A store that answers like the real queries: status, expiry and `deferredUntil`, limit last. */
function storeQuery(w: World): JobQuery {
  const jobs = () =>
    [...w.db.docs]
      .filter(([p]) => /^orgs\/[^/]+\/units\/[^/]+\/imports\/[^/]+$/.test(p))
      .sort(([a], [b]) => a.localeCompare(b));
  const refOf = (p: string): JobRef => {
    const m = p.split('/');
    return { orgId: m[1] as string, unitId: m[3] as string, importId: m[5] as string };
  };
  return {
    expired: (now, limit) =>
      Promise.resolve(
        jobs()
          .filter(([, j]) => ['staging', 'review'].includes((j as JobDoc).status))
          .filter(
            ([, j]) =>
              ((j as JobDoc).expiresAt ?? '') !== '' && String((j as JobDoc).expiresAt) < now,
          )
          .filter(([, j]) => (j as JobDoc).deferredUntil <= now)
          .slice(0, limit)
          .map(([p]) => refOf(p)),
      ),
    filesLeft: () => Promise.resolve([]),
    stuck: () => Promise.resolve([]),
  };
}

it('[R-IMP-022] a held job is deferred one hour, then two, then four, up to a day', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const held: ImportDeps = { ...w.deps, holds: () => Promise.resolve([{ category: 'imports' }]) };
  let now = Date.parse('2027-03-01T00:00:00.000Z');
  const seen: number[] = [];
  for (let i = 0; i < 7; i++) {
    const res = await sweepImports(held, storeQuery(w), {
      nowIso: at(now),
      limit: 10,
      stuckAfterIso: '',
    });
    expect(res.held).toBe(1);
    const until = Date.parse(job(w, r.importId).deferredUntil);
    seen.push((until - now) / HOUR);
    const early = await sweepImports(held, storeQuery(w), {
      nowIso: at(now + 1),
      limit: 10,
      stuckAfterIso: '',
    });
    expect(early.held, 'not looked at again before its time').toBe(0);
    now = until;
  }
  expect(seen).toEqual([1, 2, 4, 8, 16, 24, 24]);
  expect(job(w, r.importId).deferrals).toBe(7);
});
it('[R-IMP-022] a job whose holds cannot be read is deferred the same way', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const down: ImportDeps = { ...w.deps, holds: () => Promise.reject(new Error('DOWN')) };
  const now = Date.parse('2027-03-01T00:00:00.000Z');
  const res = await sweepImports(down, storeQuery(w), {
    nowIso: at(now),
    limit: 10,
    stuckAfterIso: '',
  });
  expect(res.unreadable).toBe(1);
  expect(job(w, r.importId).deferredUntil).toBe(at(now + HOUR));
});
it('[R-IMP-022] more than 200 blocked jobs cannot starve a job that can be swept', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const base = job(w, r.importId);
  const other = { ...base, unitId: 'u2' };
  for (let i = 0; i < 250; i++)
    w.db.seed(jobKey(`blocked${String(i).padStart(4, '0')}`), { ...base, fileRef: null });
  w.db.seed(`orgs/${ORG}/units/u2/imports/free`, { ...other, fileRef: null });
  w.db.seed(`orgs/${ORG}/units/u2`, { name: 'Two', status: 'active' });
  const deps: ImportDeps = {
    ...w.deps,
    holds: (_o, unit) => Promise.resolve(unit === 'u1' ? [{ category: 'imports' }] : []),
  };
  const now = Date.parse('2027-03-01T00:00:00.000Z');
  const opts = { nowIso: at(now), limit: 200, stuckAfterIso: '' };
  const first = await sweepImports(deps, storeQuery(w), opts);
  expect(first).toMatchObject({ held: 200, abandoned: 0 });
  const second = await sweepImports(deps, storeQuery(w), opts);
  expect(second).toMatchObject({ held: 51, abandoned: 1 });
  expect(w.db.at<JobDoc>(`orgs/${ORG}/units/u2/imports/free`)?.status).toBe('abandoned');
});
