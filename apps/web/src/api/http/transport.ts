import { ApiError } from '../errors';
import { serverTimeOf } from '../clock';
import type { Transport } from '../transport';
import { ERROR_CODES } from '../types';
import type { CallableName, ErrorCode } from '../types';
import { CODE_ALIAS } from './code-alias';
import { FUNCTION_ID } from './function-ids';
import { ADMIN_FUNCTION_ID } from './function-ids-admin';
import { detailsOf, fromWire, toWire } from './map';

export const TIMEOUT_MS = 10_000;
export const CLAIM_TIMEOUT_MS = 15_000;

export interface HttpOptions {
  /** `/api` (same origin, through a Hosting rewrite) unless `VITE_FUNCTIONS_URL` says otherwise. */
  readonly baseUrl: string;
  /** The Firebase ID token; `refresh` asks for a new one (an old token is renewed once, SI-13). */
  readonly getToken: (refresh: boolean) => Promise<string>;
  readonly getAppCheckToken?: () => Promise<string | undefined>;
  readonly fetchFn?: typeof fetch;
  /** Called with the server's time (its `Date` header) after each answer (P-56). */
  readonly onServerTime?: (ms: number) => void;
  readonly online?: () => boolean;
}

const asCode = (value: unknown): ErrorCode => {
  const code = typeof value === 'string' ? (CODE_ALIAS[value] ?? value) : value;
  return typeof code === 'string' && (ERROR_CODES as readonly string[]).includes(code)
    ? (code as ErrorCode)
    : 'UNKNOWN';
};

interface Answer {
  readonly result?: unknown;
  readonly error?: unknown;
}

/** One request: tokens, timeout, the call itself and the answer turned into a result or an error. */
async function attempt(
  options: HttpOptions,
  name: CallableName,
  input: unknown,
  refresh: boolean,
): Promise<unknown> {
  const id = (FUNCTION_ID as Readonly<Record<string, string>>)[name] ?? ADMIN_FUNCTION_ID[name];
  // A callable whose server work is not merged yet is refused here, before anything is sent.
  if (id === undefined) throw new ApiError('UNKNOWN');
  const doFetch = options.fetchFn ?? fetch;
  const token = await options.getToken(refresh);
  const appCheck = await options.getAppCheckToken?.();
  const control = new AbortController();
  const limit = name === 'slots.claim' ? CLAIM_TIMEOUT_MS : TIMEOUT_MS;
  const timer = setTimeout(() => control.abort(), limit);
  try {
    const response = await doFetch(`${options.baseUrl}/${id}`, {
      method: 'POST',
      cache: 'no-store',
      signal: control.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(appCheck === undefined ? {} : { 'X-Firebase-AppCheck': appCheck }),
      },
      body: JSON.stringify({ data: toWire(name, input) }),
    });
    const serverMs = serverTimeOf(response.headers);
    if (serverMs !== undefined) options.onServerTime?.(serverMs);
    const body = (await response.json().catch(() => ({}))) as Answer;
    if (response.ok && body.result !== undefined) return fromWire(name, input, body.result);
    const { code, details } = detailsOf(body.error);
    throw new ApiError(asCode(code), details);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls the callable Cloud Functions with the Firebase callable protocol: POST `{data}` with the
 * ID token and the App Check token; the answer is `{result}` or `{error}`. Offline it throws
 * NETWORK without sending; after the timeout it throws NETWORK; nothing is queued or retried
 * after the network returns (R-UX-054). The server's typed code is `error.details.appCode`.
 */
// @rule R-UX-054
export function createHttpTransport(options: HttpOptions): Transport {
  const online = options.online ?? (() => typeof navigator === 'undefined' || navigator.onLine);
  return {
    async call(name, input) {
      if (!online()) throw new ApiError('NETWORK');
      try {
        return await attempt(options, name, input, false);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'SESSION_EXPIRED') throw error;
        return attempt(options, name, input, true);
      }
    },
  };
}
