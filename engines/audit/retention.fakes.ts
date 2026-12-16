import { planPurge, type LegalHold, type PurgeCandidate, type RetentionPolicy } from './index';

export const NOW = new Date('2026-06-01T00:00:00.000Z');
export const DAY = 86_400_000;
export const ago = (days: number, extraMs = 0) =>
  new Date(NOW.getTime() - days * DAY - extraMs).toISOString();
export const pathOf = (id: string) => `orgs/o1/records/${id}`;
export const cand = (id: string, createdAt: string, category = 'records'): PurgeCandidate => ({
  path: pathOf(id),
  category,
  createdAt,
});
/** Plans a purge and returns the record IDs (the last path segment) for short expectations. */
export const plan = (policy: unknown, items: unknown, now: unknown = NOW, holds: unknown = []) =>
  planPurge(
    policy as RetentionPolicy,
    now as Date,
    items as PurgeCandidate[],
    holds as LegalHold[],
  ).map((p) => p.split('/').pop());
export const throwsInvalid = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return 'OK';
};
