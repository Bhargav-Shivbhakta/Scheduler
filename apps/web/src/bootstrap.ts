import { createMockAuth } from './auth/mock-auth';
import type { SignInFailure, ThemeId } from './auth/session';
import { createMockServer } from './api/mock/server';
import { createHttpTransport, type Transport } from './api/transport';
import type { AuthPort } from './auth/session';

export interface Deps {
  readonly auth: AuthPort;
  readonly transport: Transport;
}

/**
 * Wires the app. Until the Cloud Functions backend is deployed the mock server answers every
 * callable (VITE_API_MODE=mock, the default). Set VITE_API_MODE=http and VITE_FUNCTIONS_URL for
 * the real callables. The mock reads test switches from the page address: `mockFail`
 * (`slots.claim:SLOT_TAKEN:1`), `mockOrg=default`, `mockSurveys=1`, `mockSignIn=NOT_ON_ROSTER`.
 */
export function createDeps(search: string = window.location.search): Deps {
  const params = new URLSearchParams(search);
  const auth = createMockAuth({
    themeId: (params.get('mockOrg') ?? 'sdsu') as ThemeId,
    ...(params.get('mockSignIn') === null
      ? {}
      : { signInFails: params.get('mockSignIn') as SignInFailure }),
  });
  if (import.meta.env['VITE_API_MODE'] === 'http') {
    const baseUrl = String(import.meta.env['VITE_FUNCTIONS_URL'] ?? '');
    return { auth, transport: createHttpTransport({ baseUrl, getToken: () => auth.token() }) };
  }
  const transport = createMockServer({
    surveys: params.get('mockSurveys') === '1',
    failures: params.getAll('mockFail'),
  });
  (window as unknown as { __schedulerMock?: unknown }).__schedulerMock = transport;
  return { auth, transport };
}
