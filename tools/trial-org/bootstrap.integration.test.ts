import { expect, it } from 'vitest';
import { bootstrapOrg, seedDemo, type DocStore } from './bootstrap';

const memory = (): DocStore & { docs: Map<string, object> } => {
  const docs = new Map<string, object>();
  return {
    docs,
    doc: (path) => ({
      get: () => Promise.resolve({ exists: docs.has(path) }),
      set: (data) => Promise.resolve(void docs.set(path, data)),
    }),
  };
};
const env = {
  TRIAL_STARTS: '2027-02-01T08:00:00Z',
  TRIAL_ENDS: '2027-03-31T07:00:00Z',
  OPERATOR_NAME: 'Test Operator',
  PRIVACY_CONTACT: 'privacy@example.test',
};
const now = () => new Date('2027-01-20T00:00:00Z');

it('[R-PRV-033] bootstrap creates the staging marker and the trial org once, and a second run changes nothing', async () => {
  const db = memory();
  expect(await bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env, now })).toEqual({
    environment: 'created',
    org: 'created',
  });
  expect(db.docs.get('system/environment')).toEqual({ kind: 'staging' });
  expect(db.docs.get('orgs/sdsu-trial')).toMatchObject({ kind: 'trial', signInMode: 'trial_sdsu' });
  expect(await bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env, now })).toEqual({
    environment: 'kept',
    org: 'kept',
  });
});

it('[R-PRV-032] bootstrap refuses a trial longer than 120 days and a missing tenant, and writes nothing', async () => {
  const db = memory();
  const long = { ...env, TRIAL_ENDS: '2027-09-01T00:00:00Z' };
  await expect(bootstrapOrg(db, { orgId: 'o', tenantId: 'tn-1', env: long, now })).rejects.toThrow(
    /dates/,
  );
  await expect(bootstrapOrg(db, { orgId: 'o', tenantId: '', env, now })).rejects.toThrow(/TENANT/);
  expect(db.docs.size).toBe(0);
});

it('[R-PRV-033] seed adds one demo unit and term, no person data, and is safe to repeat', async () => {
  const db = memory();
  await seedDemo(db, 'sdsu-trial');
  expect([...db.docs.keys()].sort()).toEqual([
    'orgs/sdsu-trial/terms/t-demo',
    'orgs/sdsu-trial/units/u-demo',
  ]);
  expect(await seedDemo(db, 'sdsu-trial')).toEqual({ unit: 'kept', term: 'kept' });
});
