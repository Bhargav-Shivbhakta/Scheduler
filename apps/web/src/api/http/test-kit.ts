import { createHttpTransport } from './transport';
import type { HttpOptions } from './transport';

export const json = (body: unknown, init: ResponseInit = {}) =>
  Promise.resolve(new Response(JSON.stringify(body), init));

export function make(fetchFn: typeof fetch, extra: Partial<HttpOptions> = {}) {
  return createHttpTransport({
    baseUrl: '/api',
    getToken: () => Promise.resolve('tok'),
    fetchFn,
    online: () => true,
    ...extra,
  });
}
export const fetchOf = (fn: (url: string, init: RequestInit) => Promise<Response>) =>
  fn as unknown as typeof fetch;
