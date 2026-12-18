import { adminSessionFor } from './admin-seed';
import { make, NOW } from './test-kit';

export { NOW };
export const U1 = 'orgs/o1/units/u1';
export const U2 = 'orgs/o1/units/u2';

/** A mock server signed in as a kind of person in a kind of organization. */
export const as = (role: string, kind = 'live', scenarios: string[] = []) => {
  const admin = adminSessionFor(role, kind);
  return make({ ...(admin === undefined ? {} : { admin }), scenarios });
};

export const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'THROWN';
  }
};
