import { createMockAuth } from './auth/mock-auth';
import type { SignInFailure, ThemeId } from './auth/session';
import { createClock } from './api/clock';
import { createMockServer } from './api/mock/server';
import { mockPush } from './app/device-mock';
import type { Role } from './api/types-host';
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
/** `mockRole=host` (professor only), `both` (professor and ISA); default ISA only. */
function rolesOf(value: string | null): readonly Role[] {
  if (value === 'host') return ['host'];
  return value === 'both' ? ['worker', 'host'] : ['worker'];
}

export function createMockDeps(search: string = window.location.search): Deps {
  const params = new URLSearchParams(search);
  const account = params.get('mockAccount');
  const roles = rolesOf(params.get('mockRole'));
  const trial = params.get('mockTrial') === '1';
  const auth = createMockAuth({
    roles,
    trial,
    ...(account === null ? {} : { account }),
    themeId: (params.get('mockOrg') ?? 'sdsu') as ThemeId,
    ...(params.get('mockSignIn') === null
      ? {}
      : { signInFails: params.get('mockSignIn') as SignInFailure }),
  });
  (window as unknown as { __schedulerMockAuth?: unknown }).__schedulerMockAuth = auth;
  // `mockSkew=300000` makes this device's clock 5 minutes ahead of the mock server's (P-56).
  const skew = Number(params.get('mockSkew') ?? 0);
  const clock = createClock(() => Date.now() + skew);
  const server = createMockServer({
    surveys: params.get('mockSurveys') === '1',
    scenarios: params.getAll('mockScenario'),
    failures: params.getAll('mockFail'),
    roles,
    trial,
  });
  const transport = {
    async call(name: Parameters<typeof server.call>[0], input: unknown) {
      clock.sync(Date.now());
      return server.call(name, input);
    },
  };
  (window as unknown as { __schedulerMock?: unknown }).__schedulerMock = server;
  const universityName = mockUniversity(params);
  return { auth, transport, push: mockPush, org: { universityName }, now: clock.now };
}
