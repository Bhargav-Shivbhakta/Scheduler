import { expect, it } from 'vitest';
import { createHttpTransport } from './transport';

function respond(status: number, body: unknown): typeof fetch {
  return (() =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;
}
const make = (fetchFn: typeof fetch) =>
  createHttpTransport({
    baseUrl: 'https://f.example',
    getToken: () => Promise.resolve('tok'),
    fetchFn,
  });

it('posts the input as callable data with a bearer token and returns the result', async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  const fetchFn = ((url: string, init: RequestInit) => {
    seen = { url, init };
    return Promise.resolve(new Response(JSON.stringify({ result: { ok: 1 } })));
  }) as unknown as typeof fetch;
  await expect(make(fetchFn).call('slots.claim', { eventPath: 'e' })).resolves.toEqual({ ok: 1 });
  expect(seen?.url).toBe('https://f.example/slots.claim');
  expect(seen?.init.body).toBe(JSON.stringify({ data: { eventPath: 'e' } }));
  expect((seen?.init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
});

it('maps a typed refusal to an ApiError with its details', async () => {
  const body = { error: { message: 'SLOT_TAKEN', details: { similar: [] } } };
  await expect(make(respond(409, body)).call('slots.claim', {})).rejects.toMatchObject({
    code: 'SLOT_TAKEN',
    details: { similar: [] },
  });
});

it('shows an unknown or missing code as the generic error', async () => {
  const odd = { error: { message: 'Something with internal words', details: 'x' } };
  await expect(make(respond(500, odd)).call('slots.claim', {})).rejects.toMatchObject({
    code: 'UNKNOWN',
    details: {},
  });
  await expect(make(respond(500, {})).call('slots.claim', {})).rejects.toMatchObject({
    code: 'UNKNOWN',
  });
});

it('reports a failed connection as NETWORK', async () => {
  const down = (() => Promise.reject(new TypeError('x'))) as unknown as typeof fetch;
  await expect(make(down).call('slots.claim', {})).rejects.toMatchObject({ code: 'NETWORK' });
});

it('[R-UX-052] reports the server time from the Date header after each answer', async () => {
  const seen: number[] = [];
  const transport = createHttpTransport({
    baseUrl: 'https://f.example.invalid',
    getToken: async () => 't',
    onServerTime: (ms) => seen.push(ms),
    fetchFn: async () =>
      new Response(JSON.stringify({ result: {} }), {
        status: 200,
        headers: { Date: 'Fri, 18 Dec 2026 17:00:00 GMT' },
      }),
  });
  await transport.call('slots.claim', {});
  expect(seen).toEqual([Date.parse('2026-12-18T17:00:00Z')]);
});
