import { createMockAuth } from './auth/mock-auth';
import type { SignInFailure, ThemeId } from './auth/session';
import { createClock } from './api/clock';
import { adminSessionFor } from './api/mock/admin-seed';
import { createMockServer } from './api/mock/server';
import { mockPush } from './app/device-mock';
import type { Deps } from './bootstrap';

const mockUniversity = (params: URLSearchParams): string =>
  (params.get('mockOrg') ?? 'sdsu') === 'sdsu'
    ? 'San Diego State University'
    : 'Example University';

/**
 * The mock wiring: the mock server answers every callable and the mock university sign-in signs
 * in. It is only ever loaded when `__MOCKS__` is true; a production build (VITE_API_MODE=http)
 * never contains it (T-57). It reads test switches from the page address: `mockFail`
 * (`slots.claim:SLOT_TAKEN:1`), `mockOrg=default`, `mockSurveys=1`, `mockSignIn=ORG_INACTIVE`, `mockAccount=sam@example.edu` (not on a roster) or `mockAccount=sam@gmail.example` (not a university account).
 */
export function createMockDeps(search: string = window.location.search): Deps {
  const params = new URLSearchParams(search);
  const account = params.get('mockAccount');
  const admin = adminSessionFor(
    params.get('mockRole') ?? 'worker',
    params.get('mockKind') ?? 'live',
  );
  const auth = createMockAuth({
    ...(account === null ? {} : { account }),
    ...(admin === undefined ? {} : { admin }),
    themeId: (params.get('mockOrg') ?? 'sdsu') as ThemeId,
    ...(params.get('mockSignIn') === null
      ? {}
      : { signInFails: params.get('mockSignIn') as SignInFailure }),
  });
  (window as unknown as { __schedulerMockAuth?: unknown }).__schedulerMockAuth = auth;
  // `mockSkew=300000` makes this device's clock 5 minutes ahead of the mock server's (P-56).
  const skew = Number(params.get('mockSkew') ?? 0);
  // `mockNow=2027-01-05T18:00:00Z` moves both the device and the mock server to that day (clock keeps running).
  const shift =
    params.get('mockNow') === null ? 0 : Date.parse(params.get('mockNow') ?? '') - Date.now();
  const clock = createClock(() => Date.now() + shift + skew);
  const { transport } = mockTransport(params, admin, shift, clock);
  return {
    auth,
    transport,
    push: mockPush,
    org: { universityName: mockUniversity(params) },
    now: clock.now,
    upload: () => Promise.resolve(),
  };
}

function mockTransport(
  params: URLSearchParams,
  admin: ReturnType<typeof adminSessionFor>,
  shift: number,
  clock: ReturnType<typeof createClock>,
) {
  const server = createMockServer({
    now: () => Date.now() + shift,
    ...(admin === undefined ? {} : { admin }),
    surveys: params.get('mockSurveys') === '1',
    scenarios: params.getAll('mockScenario'),
    failures: params.getAll('mockFail'),
  });
  (window as unknown as { __schedulerMock?: unknown }).__schedulerMock = server;
  const transport = {
    async call(name: Parameters<typeof server.call>[0], input: unknown) {
      clock.sync(Date.now() + shift);
      return server.call(name, input);
    },
  };
  return { transport };
}
