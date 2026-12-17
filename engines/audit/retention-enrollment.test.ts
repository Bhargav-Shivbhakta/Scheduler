import { expect, it } from 'vitest';
import { ago, cand, plan } from './retention.fakes';

const old = () => [cand('a', ago(5000), 'enrollment'), cand('b', ago(100_000), 'enrollment')];

it('[R-PRV-010] enrollment records are never purged while the organization has no enrollment schedule', () => {
  expect(plan({}, old())).toEqual([]);
  expect(plan({ retentionDays: {} }, old())).toEqual([]);
  expect(plan({ retentionDays: { imports: 30, records: 30 } }, old())).toEqual([]);
});
it('[R-PRV-010] a record that describes enrollment data is kept until enrollment has a schedule too', () => {
  const described = [{ ...cand('a', ago(5000), 'audit'), categories: ['imports', 'enrollment'] }];
  expect(plan({ retentionDays: { audit: 30, imports: 30 } }, described)).toEqual([]);
  expect(plan({ retentionDays: { audit: 30, imports: 30, enrollment: 30 } }, described)).toEqual([
    'a',
  ]);
});
it('[R-PRV-018] once the university sets an enrollment period, only older enrollment records are purged', () => {
  const policy = { retentionDays: { enrollment: 365 } };
  expect(
    plan(policy, [cand('a', ago(400), 'enrollment'), cand('b', ago(200), 'enrollment')]),
  ).toHaveLength(1);
});
