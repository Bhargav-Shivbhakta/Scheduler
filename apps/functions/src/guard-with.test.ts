import { expect, it } from 'vitest';
import { guardWith } from './guard-with';
import type { CallLog } from './guard-with';

const map = (e: unknown) => ({
  code: 'permission-denied' as const,
  message: 'No.',
  appCode: 'NOT_AUTHORIZED',
  details: { retryAfterMs: 5 },
  detail: String(e),
});

it('[R-API-010] logs the name, the typed code and the duration of an answer, and nothing else', async () => {
  const logs: CallLog[] = [];
  let t = 100;
  const out = await guardWith(
    map,
    () => Promise.resolve('x'),
    'hours-mine',
    (l) => logs.push(l),
    () => (t += 7),
  );
  expect(out).toBe('x');
  expect(logs).toEqual([{ name: 'hours-mine', code: 'ok', ms: 7 }]);
});

it('[R-API-010] logs a refusal by its typed code, never its message, path or token', async () => {
  const logs: CallLog[] = [];
  const secret = 'orgs/o1/people/w1 token abc';
  await expect(
    guardWith(
      map,
      () => Promise.reject(new Error(secret)),
      'notices-change',
      (l) => logs.push(l),
    ),
  ).rejects.toMatchObject({ code: 'permission-denied', details: { appCode: 'NOT_AUTHORIZED' } });
  expect(logs).toHaveLength(1);
  expect(Object.keys(logs[0] as object).sort()).toEqual(['code', 'ms', 'name']);
  expect(JSON.stringify(logs)).not.toContain('orgs/');
  expect(logs[0]?.code).toBe('NOT_AUTHORIZED');
});

it('[R-API-010] an unnamed call is not logged, and the error is still mapped', async () => {
  const logs: CallLog[] = [];
  await expect(
    guardWith(
      map,
      () => Promise.reject(new Error('x')),
      undefined,
      (l) => logs.push(l),
    ),
  ).rejects.toMatchObject({ code: 'permission-denied' });
  expect(logs).toEqual([]);
});

it('[R-API-010] falls back to the platform logger without throwing', async () => {
  await expect(guardWith(map, () => Promise.resolve(1), 'ping-x')).resolves.toBe(1);
});
