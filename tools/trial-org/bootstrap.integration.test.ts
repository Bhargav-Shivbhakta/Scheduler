import { expect, it } from 'vitest';
import { emailHmac, pepperCanary } from '@scheduler/engine-identity';
import { bootstrapOrg, seedDemo, setOwnerList, verifyOwnerList, type DocStore } from './bootstrap';
import { ownerListRefusals, resolveTarget } from './guards';

const memory = (): DocStore & { docs: Map<string, object> } => {
  const docs = new Map<string, object>();
  return {
    docs,
    doc: (path) => ({
      get: () =>
        Promise.resolve({
          exists: docs.has(path),
          data: () => docs.get(path) as object | undefined,
        }),
      set: (data, o) =>
        Promise.resolve(void docs.set(path, o?.merge ? { ...docs.get(path), ...data } : data)),
    }),
  };
};
const env = {
  TRIAL_STARTS: '2027-02-01T08:00:00Z',
  TRIAL_ENDS: '2027-03-31T07:00:00Z',
  OPERATOR_NAME: 'Test Operator',
  PRIVACY_CONTACT: 'privacy@example.test',
  PLATFORM_OWNER_SDSU_EMAIL: '  Owner.Me@SDSU.edu ',
  DATA_ACCESS_LOGS_ON: '2027-01-10',
  TRIAL_LINK_PEPPER: 'test-pepper-0123456789abcdef',
};
const now = () => new Date('2027-01-20T00:00:00Z');

it('[R-PRV-033] bootstrap creates the staging marker and the trial org once, and a second run changes nothing', async () => {
  const db = memory();
  expect(await bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env, now })).toEqual({
    environment: 'created',
    org: 'created',
    owners: 'set',
    gate: 'set',
  });
  expect(db.docs.get('system/environment')).toEqual({ kind: 'staging' });
  expect(db.docs.get('orgs/sdsu-trial')).toMatchObject({ kind: 'trial', signInMode: 'trial_sdsu' });
  expect(await bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env, now })).toEqual({
    environment: 'kept',
    org: 'kept',
    owners: 'set',
    gate: 'set',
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

it('[R-ACC-023] bootstrap writes only the HMAC of the owner address, lowercased, and the gate item 9 dates; the address is never stored', async () => {
  const db = memory();
  await bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env, now });
  const hmac = emailHmac(env.TRIAL_LINK_PEPPER, 'owner.me@sdsu.edu');
  expect(db.docs.get('system/platformOwners')).toEqual({
    testerEmailHmacs: [hmac],
    pepperCanary: pepperCanary(env.TRIAL_LINK_PEPPER),
  });
  expect(db.docs.get('system/trialGate')).toMatchObject({
    dataAccessLogsOnAt: '2027-01-10T00:00:00.000Z',
  });
  expect(JSON.stringify([...db.docs])).not.toMatch(/owner\.me/i);
});

it('[R-ACC-023] bootstrap refuses a missing or non-SDSU owner address, a missing pepper and a future logs date, and writes nothing', async () => {
  for (const bad of [
    { PLATFORM_OWNER_SDSU_EMAIL: '' },
    { PLATFORM_OWNER_SDSU_EMAIL: 'me@gmail.com' },
    { TRIAL_LINK_PEPPER: '' },
    { DATA_ACCESS_LOGS_ON: '2027-02-10' },
  ]) {
    const db = memory();
    await expect(
      bootstrapOrg(db, { orgId: 'sdsu-trial', tenantId: 'tn-1', env: { ...env, ...bad }, now }),
    ).rejects.toThrow();
  }
});

it('[R-ACC-023] the owner list is its own step: it writes only the HMAC, keeps the uids, and works without the trial org or the staging marker', async () => {
  const db = memory();
  db.docs.set('system/platformOwners', { uids: ['u1'] });
  expect(await setOwnerList(db, env)).toEqual({ owners: 'set' });
  expect(db.docs.get('system/platformOwners')).toEqual({
    uids: ['u1'],
    testerEmailHmacs: [emailHmac(env.TRIAL_LINK_PEPPER, 'owner.me@sdsu.edu')],
    pepperCanary: pepperCanary(env.TRIAL_LINK_PEPPER),
  });
  expect([...db.docs.keys()]).toEqual(['system/platformOwners']);
  await expect(
    setOwnerList(db, { ...env, PLATFORM_OWNER_SDSU_EMAIL: 'x@gmail.com' }),
  ).rejects.toThrow();
  expect(ownerListRefusals('any-project', 'any-project')).toEqual([]);
  expect(ownerListRefusals('any-project', 'other')).toHaveLength(1);
  expect(ownerListRefusals('', '')).toHaveLength(1);
});

it('[R-ACC-027] owner-list-verify passes only with the list and a canary that match this pepper', async () => {
  const db = memory();
  expect(await verifyOwnerList(db, env)).toBe(false);
  await setOwnerList(db, env);
  expect(await verifyOwnerList(db, env)).toBe(true);
  expect(
    await verifyOwnerList(db, { ...env, TRIAL_LINK_PEPPER: 'another-pepper-0123456789' }),
  ).toBe(false);
  db.docs.set('system/platformOwners', { testerEmailHmacs: ['x'] });
  expect(await verifyOwnerList(db, env)).toBe(false);
});

it('[R-PRV-033] a rehearsal never falls back to the real tenant: unset, equal or missing org settings refuse', () => {
  const base = {
    TRIAL_ORG_ID: 'sdsu-trial',
    TRIAL_TENANT_ID: 'real',
    TRIAL_REHEARSAL_TENANT_ID: 'rehearse',
  };
  expect(resolveTarget(base, false)).toEqual({ orgId: 'sdsu-trial', tenantId: 'real' });
  expect(resolveTarget(base, true)).toEqual({
    orgId: 'rehearsal-sdsu-trial',
    tenantId: 'rehearse',
  });
  expect(() => resolveTarget({ ...base, TRIAL_REHEARSAL_TENANT_ID: '' }, true)).toThrow(
    /REHEARSAL/,
  );
  expect(() => resolveTarget({ ...base, TRIAL_REHEARSAL_TENANT_ID: undefined }, true)).toThrow();
  expect(() => resolveTarget({ ...base, TRIAL_REHEARSAL_TENANT_ID: 'real' }, true)).toThrow(
    /real trial tenant/,
  );
  expect(() => resolveTarget({ ...base, TRIAL_REHEARSAL_TENANT_ID: 'real' }, false)).toThrow();
  expect(() => resolveTarget({ ...base, TRIAL_ORG_ID: '' }, false)).toThrow(/TRIAL_ORG_ID/);
  expect(() => resolveTarget({ ...base, TRIAL_TENANT_ID: '' }, true)).toThrow(/TRIAL_TENANT_ID/);
});
