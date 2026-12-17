import { afterEach, expect, it, vi } from 'vitest';
import { fetchOf, json, make } from './test-kit';

afterEach(() => vi.useRealTimers());

it('the HTTP adapter: [R-UX-054] keeps the reason, the wait and the over-20 numbers, and nothing else', async () => {
  const details = {
    appCode: 'NEEDS_HOUR_REASON',
    reason: 'WEEKLY_CAP',
    details: {
      allocatedMinutes: 1100,
      workMinutes: 60,
      slotMinutes: 90,
      softLimitMinutes: 1200,
      maxGradingMinutes: 1050,
      expiresAt: '2027-03-09T18:00:00.000Z',
      weekStart: '2027-03-08T08:00:00.000Z',
      unitLabel: 'Computer Science',
      retryAfterMs: 4000,
      secret: 'no',
    },
  };
  const t = make(fetchOf(() => json({ error: { message: 'x', details } }, { status: 400 })));
  const error = await t.call('slots.claim', {}).catch((e: unknown) => e);
  expect(error).toMatchObject({
    code: 'NEEDS_HOUR_REASON',
    details: {
      reason: 'WEEKLY_CAP',
      retryAfterMs: 4000,
      overCap: {
        allocatedMinutes: 1100,
        proctoringMinutes: 60,
        limitMinutes: 1200,
        thisShiftMinutes: 90,
        newGradingMaxMinutes: 1050,
        unitLabel: 'Computer Science',
        weekStart: '2027-03-08T08:00:00.000Z',
      },
    },
  });
  expect(JSON.stringify((error as { details: unknown }).details)).not.toContain('secret');
});

it('the HTTP adapter: [R-UX-054] renews an old token once; a second SESSION_EXPIRED is the error', async () => {
  const refreshes: boolean[] = [];
  const expired = () =>
    json({ error: { details: { appCode: 'SESSION_EXPIRED' } } }, { status: 401 });
  let calls = 0;
  const fetchFn = fetchOf(() => (++calls === 1 ? expired() : json({ result: { ok: true } })));
  const t = make(fetchFn, {
    getToken: (r) => {
      refreshes.push(r);
      return Promise.resolve('tok');
    },
  });
  await expect(t.call('hours.mine', {})).resolves.toEqual({ ok: true });
  expect(refreshes).toEqual([false, true]);
  const again = make(fetchOf(expired));
  await expect(again.call('hours.mine', {})).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
});

it('the HTTP adapter: [R-UX-052] reports the server time from the Date header, and ignores a cached answer', async () => {
  const seen: number[] = [];
  const head = (h: Record<string, string>) =>
    make(
      fetchOf(() => json({ result: {} }, { headers: h })),
      { onServerTime: (ms) => seen.push(ms) },
    );
  await head({ Date: 'Fri, 18 Dec 2026 17:00:00 GMT' }).call('hours.mine', {});
  await head({ Date: 'Fri, 18 Dec 2026 17:00:00 GMT', Age: '30' }).call('hours.mine', {});
  expect(seen).toEqual([Date.parse('2026-12-18T17:00:00Z')]);
});

it('the HTTP adapter: [R-UX-054] a failed connection is NETWORK', async () => {
  const down = fetchOf(() => Promise.reject(new TypeError('x')));
  await expect(make(down).call('hours.mine', {})).rejects.toMatchObject({ code: 'NETWORK' });
});
