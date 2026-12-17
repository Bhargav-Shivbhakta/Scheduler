import { ApiError, type ErrorDetails } from './errors';
import { serverTimeOf } from './clock';
import { ERROR_CODES, type CallableName, type ErrorCode } from './types';

/** One callable invocation. Implementations throw ApiError for every refusal. */
export interface Transport {
  call(name: CallableName, input: unknown): Promise<unknown>;
}

export interface HttpOptions {
  readonly baseUrl: string;
  readonly getToken: () => Promise<string>;
  readonly fetchFn?: typeof fetch;
  /** Called with the server's time (its `Date` header) after each answer (P-56). */
  readonly onServerTime?: (ms: number) => void;
}

const asCode = (value: unknown): ErrorCode =>
  typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value)
    ? (value as ErrorCode)
    : 'UNKNOWN';

function detailsOf(value: unknown): ErrorDetails {
  return typeof value === 'object' && value !== null ? (value as ErrorDetails) : {};
}

/**
 * Calls an HTTPS callable Cloud Function with the Firebase callable protocol:
 * POST {data} with a bearer token; the answer is {result} or {error: {message, details}}.
 * The server puts its typed code in `error.message`; nothing else is shown to the person.
 */
export function createHttpTransport(options: HttpOptions): Transport {
  const doFetch = options.fetchFn ?? fetch;
  return {
    async call(name, input) {
      const token = await options.getToken();
      let response: Response;
      try {
        response = await doFetch(`${options.baseUrl}/${name}`, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ data: input }),
        });
      } catch {
        throw new ApiError('NETWORK');
      }
      const serverMs = serverTimeOf(response.headers);
      if (serverMs !== undefined) options.onServerTime?.(serverMs);
      const body = (await response.json().catch(() => ({}))) as {
        result?: unknown;
        error?: { message?: unknown; details?: unknown };
      };
      if (response.ok && body.result !== undefined) return body.result;
      throw new ApiError(asCode(body.error?.message), detailsOf(body.error?.details));
    },
  };
}
