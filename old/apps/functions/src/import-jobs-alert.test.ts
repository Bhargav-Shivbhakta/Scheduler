import type { ImportDeps, JobQuery } from '@scheduler/engine-import';
import { expect, it, vi } from 'vitest';

vi.mock('@scheduler/engine-import', async (original) => ({
  ...(await original<object>()),
  sweepImports: () =>
    Promise.resolve({
      abandoned: 0,
      held: 0,
      unreadable: 2,
      filesDeleted: 0,
      resumed: 0,
      failed: 1,
    }),
}));

const { runImportSweep } = await import('./import-jobs');

it('[R-IMP-019] a commit given up on raises an ops alert, and unreadable holds are reported', async () => {
  const logged: [string, Record<string, string>][] = [];
  const out = await runImportSweep(
    {} as ImportDeps,
    {} as JobQuery,
    new Date('2027-02-01T12:00:00.000Z'),
    (m, d) => void logged.push([m, d]),
  );
  expect(out.failed).toBe(1);
  expect(logged).toEqual([
    ['ALERT import commit failed', { failed: '1' }],
    ['import holds unreadable', { jobs: '2' }],
  ]);
});
