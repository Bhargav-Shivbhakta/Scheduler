import { afterEach, expect, it, vi } from 'vitest';
import { fetchOf, json, make } from './test-kit';

afterEach(() => vi.useRealTimers());

it('the HTTP adapter: [R-UX-054] posts to the same-origin function URL with both tokens and no-store', async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  const fetchFn = fetchOf((url, init) => {
    seen = { url, init };
    return json({ result: { slotPath: 'p' } });
  });
  const t = make(fetchFn, { getAppCheckToken: () => Promise.resolve('ac') });
  await expect(t.call('slots.claim', { eventPath: 'e' })).resolves.toEqual({ slotPath: 'p' });
  expect(seen?.url).toBe('/api/slots-claimAny');
  expect(seen?.init.cache).toBe('no-store');
  expect(seen?.init.body).toBe(JSON.stringify({ data: { eventPath: 'e' } }));
  expect(seen?.init.headers).toMatchObject({
    Authorization: 'Bearer tok',
    'X-Firebase-AppCheck': 'ac',
  });
});

it('the HTTP adapter: [R-UX-054] sends no App Check header when there is no token', async () => {
  let headers: Record<string, string> = {};
  const fetchFn = fetchOf((_u, init) => {
    headers = init.headers as Record<string, string>;
    return json({ result: {} });
  });
  await make(fetchFn).call('hours.mine', {});
  expect(Object.keys(headers)).not.toContain('X-Firebase-AppCheck');
});

it('the HTTP adapter: [R-UX-054] offline: throws NETWORK without sending, and queues nothing', async () => {
  const fetchFn = vi.fn();
  const t = make(fetchFn as unknown as typeof fetch, { online: () => false });
  await expect(t.call('slots.claim', { eventPath: 'e' })).rejects.toMatchObject({
    code: 'NETWORK',
  });
  expect(fetchFn).not.toHaveBeenCalled();
});

it('the HTTP adapter: [R-UX-054] times out after 10 seconds (a claim after 15) with NETWORK', async () => {
  vi.useFakeTimers();
  const hang = fetchOf(
    (_u, init) =>
      new Promise((_res, rej) =>
        init.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError'))),
      ),
  );
  const t = make(hang);
  const read = expect(t.call('hours.mine', {})).rejects.toMatchObject({ code: 'NETWORK' });
  await vi.advanceTimersByTimeAsync(10_000);
  await read;
  let claimed = false;
  const claim = t.call('slots.claim', { eventPath: 'e' }).catch(() => (claimed = true));
  await vi.advanceTimersByTimeAsync(14_999);
  expect(claimed).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await claim;
  expect(claimed).toBe(true);
});

it('the HTTP adapter: [R-UX-054] reads details.appCode first, then the message; anything unknown is UNKNOWN', async () => {
  const refuse = (error: unknown) => make(fetchOf(() => json({ error }, { status: 400 })));
  await expect(
    refuse({ message: 'words', details: { appCode: 'SLOT_TAKEN' } }).call('slots.claim', {}),
  ).rejects.toMatchObject({ code: 'SLOT_TAKEN' });
  await expect(refuse({ message: 'NOT_ELIGIBLE' }).call('slots.claim', {})).rejects.toMatchObject({
    code: 'NOT_ELIGIBLE',
  });
  for (const odd of [
    { message: 'internal words', details: { appCode: 'RECORD_INVALID' } },
    { message: 'x', details: 'y' },
    undefined,
  ])
    await expect(refuse(odd).call('slots.claim', {})).rejects.toMatchObject({
      code: 'UNKNOWN',
      details: {},
    });
});
