import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

/** Starts the emulator test environment with the repository rules and generated test data. */
export async function startEnv(projectId: string): Promise<RulesTestEnvironment> {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const env = await initializeTestEnvironment({ projectId, firestore: { rules } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path: string, data: object) => setDoc(doc(db, path), data);
    await put('orgs/o1', { slug: 'alpha', ssoTenantId: 'tenant-a', status: 'active' });
    await put('orgs/o2', { slug: 'beta', ssoTenantId: 'tenant-b', status: 'active' });
    for (const o of ['o1', 'o2']) {
      await put(`orgs/${o}/public/profile`, { name: `Org ${o}`, timezone: 'America/Los_Angeles' });
      await put(`orgs/${o}/people/p1`, { emailLower: 'one@test.invalid', status: 'active' });
      await put(`orgs/${o}/people/p2`, { emailLower: 'two@test.invalid', status: 'active' });
      await put(`orgs/${o}/people/p1/booking/t1`, { assignments: [] });
      await put(`orgs/${o}/people/p1/ledgers/2027-W05`, { proctoringMinutes: 0 });
      await put(`orgs/${o}/people/p1/busyBlocks/b1`, { source: 'self' });
      await put(`orgs/${o}/people/p1/enrollments/off1`, { offeringId: 'off1', termId: 't1' });
      await put(`orgs/${o}/units/u1/memberships/p1`, { roles: ['worker'], active: true });
      await put(`orgs/${o}/units/u1/memberships/p2`, { roles: ['unit_admin'], active: true });
      await put(`orgs/${o}/units/u1/memberships/p3`, { roles: ['unit_admin'], active: false });
      await put(`orgs/${o}/units/u2/memberships/p1`, { roles: ['worker'], active: true });
    }
  });
  return env;
}

/**
 * Claims as the identity engine builds them: u maps unit IDs to role flags. The emulator's mock
 * token defaults `iat` and `auth_time` to 0, which the rules rightly treat as an expired session,
 * so both are set to now (seconds). A test may override `auth_time` or `firebase` explicitly.
 */
export const claims = (orgId: string, pid: string, u?: Record<string, number>, oa = false) => {
  const now = Math.floor(Date.now() / 1000);
  const base = { orgId, pid, oa, iat: now, auth_time: now };
  return u === undefined ? base : { ...base, u };
};
