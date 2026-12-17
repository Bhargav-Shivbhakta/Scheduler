import { expect, it } from 'vitest';
import { startRoster, person, worldWithDirectory } from './flow.helpers.fakes';
import type { makeWorld } from './testing.fakes';
import { ORG, UNIT_PATH } from './testing.fakes';
import type { JobDoc } from './types';

const job = (w: ReturnType<typeof makeWorld>, id: string) =>
  w.db.at<JobDoc>(`${UNIT_PATH}/imports/${id}`) as JobDoc;
const reject = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};

it('a roster needs the unit default grading minutes, present and within the organization limit', async () => {
  const w = worldWithDirectory();
  for (const bad of [undefined, -1, 1.5, '600', 1201])
    expect(
      await reject(
        startRoster(w, person('A', 'a@campus.test'), { defaultGradingMinutesPerWeek: bad }),
      ),
    ).toBe('GRADING_DEFAULT_INVALID');
  w.db.docs.delete(`orgs/${ORG}/policy/current`);
  expect(await reject(startRoster(w, person('A', 'a@campus.test')))).toBe(
    'GRADING_DEFAULT_INVALID',
  );
  const ok = worldWithDirectory();
  expect((await startRoster(ok, person('A', 'a@campus.test'))).status).toBe('review');
  expect(
    job(ok, (await startRoster(ok, person('A', 'a@campus.test'))).importId)
      .defaultGradingMinutesPerWeek,
  ).toBe(600);
});
it('stages many rows across several transactions', async () => {
  const w = worldWithDirectory();
  const rows = Array.from(
    { length: 420 },
    (_, i) => person(`Test ${i}`, `p${i}@campus.test`)[0] as string[],
  );
  const before = w.db.commits.length;
  const r = await startRoster(w, rows);
  expect(r.counts.staged).toBe(420);
  expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toHaveLength(105);
  expect(w.db.commits.length - before).toBeGreaterThanOrEqual(3);
});
