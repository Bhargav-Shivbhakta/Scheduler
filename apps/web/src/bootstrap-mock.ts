import { createMockAuth } from './auth/mock-auth';
import type { SignInFailure, ThemeId } from './auth/session';
import { createClock } from './api/clock';
import { createMockServer } from './api/mock/server';
import { mockPush } from './app/device-mock';
import type { Role } from './api/types-host';
import type { Deps } from './bootstrap';
import type { MockState } from './api/mock/state';

const mockUniversity = (params: URLSearchParams): string =>
  (params.get('mockOrg') ?? 'sdsu') === 'sdsu'
    ? 'San Diego State University'
    : 'Example University';

/**
 * The mock app's clock. A build with `VITE_MOCK_NOW` (the e2e server only) starts at that instant
 * and then runs at real speed, so no test depends on the time of day it runs at.
 */
export const mockClock = (): (() => number) => {
  const raw = String(import.meta.env['VITE_MOCK_NOW'] ?? '');
  const start = raw === '' ? Number.NaN : Number(raw);
  const origin = Date.now();
  return Number.isFinite(start) ? () => start + (Date.now() - origin) : Date.now;
};

/** The mock server gives the host role once a phone factor exists (the real one reads the ID token). */
function phoneEnrolled(): void {
  const mock = (window as unknown as { __schedulerMock?: { state: MockState } }).__schedulerMock;
  if (mock !== undefined) mock.state.trial.phoneRequired = false;
}

/** `mockRole=host` (professor only), `both` (professor and ISA); default ISA only. */
function rolesOf(value: string | null): readonly Role[] {
  if (value === 'host') return ['host'];
  return value === 'both' ? ['worker', 'host'] : ['worker'];
}

/** The mock sign-in with this page address's test switches (`mockAccount`, `mockTrial`, ...). */
function mockAuthOf(params: URLSearchParams): ReturnType<typeof createMockAuth> {
  const account = params.get('mockAccount');
  return createMockAuth({
    now: mockClock(),
    roles: rolesOf(params.get('mockRole')),
    ...(account === null ? {} : { account }),
    themeId: (params.get('mockOrg') ?? 'sdsu') as ThemeId,
    ...(params.get('mockTrial') === null
      ? {}
      : {
          trial: {
            ...(params.get('mockLink') === null ? {} : { link: params.get('mockLink') as string }),
            ...(params.get('mockPhone') === '1' ? { phone: true } : {}),
            onPhoneEnrolled: phoneEnrolled,
            ...(params.get('mockSend') === null
              ? {}
              : { sendFails: params.get('mockSend') as 'RATE_LIMITED' | 'FAILED' }),
          },
        }),
    ...(params.get('mockSignIn') === null
      ? {}
      : { signInFails: params.get('mockSignIn') as SignInFailure }),
  });
}

/**
 * The mock wiring: the mock server answers every callable and the mock university sign-in signs
 * in. It is only ever loaded when `__MOCKS__` is true; a production build (VITE_API_MODE=http)
 * never contains it (T-57). It reads test switches from the page address: `mockFail`
 * (`slots.claim:SLOT_TAKEN:1`), `mockOrg=default`, `mockSurveys=1`, `mockSignIn=ORG_INACTIVE`, `mockAccount=sam@example.edu` (not on a roster) or `mockAccount=sam@gmail.example` (not a university account).
 */
export function createMockDeps(search: string = window.location.search): Deps {
  const params = new URLSearchParams(search);
  const auth = mockAuthOf(params);
  (window as unknown as { __schedulerMockAuth?: unknown }).__schedulerMockAuth = auth;
  // `mockSkew=300000` makes this device's clock 5 minutes ahead of the mock server's (P-56).
  const skew = Number(params.get('mockSkew') ?? 0);
  const appNow = mockClock();
  const clock = createClock(() => appNow() + skew);
  const server = createMockServer({
    now: appNow,
    surveys: params.get('mockSurveys') === '1',
    scenarios: params.getAll('mockScenario'),
    failures: params.getAll('mockFail'),
    roles: rolesOf(params.get('mockRole')),
    trial: params.get('mockTrial') !== null,
  });
  const transport = {
    async call(name: Parameters<typeof server.call>[0], input: unknown) {
      clock.sync(appNow());
      return server.call(name, input);
    },
  };
  (window as unknown as { __schedulerMock?: unknown }).__schedulerMock = server;
  const universityName = mockUniversity(params);
  return { auth, transport, push: mockPush, org: { universityName }, now: clock.now };
}
