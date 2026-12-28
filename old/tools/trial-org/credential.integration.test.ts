import { expect, it } from 'vitest';
import { credentialProjectOf } from './credential';
import { productionRefusals, STAGING_PROJECT } from './guards';

const wif = (project: string) => ({
  type: 'external_account',
  service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/deploy@${project}.iam.gserviceaccount.com:generateAccessToken`,
});

it('[R-PRV-033] the credential project is read from the credential file: key, Workload Identity file or quota project', () => {
  expect(credentialProjectOf({ type: 'service_account', project_id: 'p-1' })).toBe('p-1');
  expect(credentialProjectOf(wif('scheduler-9f248'))).toBe('scheduler-9f248');
  expect(credentialProjectOf({ type: 'authorized_user', quota_project_id: 'q-1' })).toBe('q-1');
  expect(credentialProjectOf({ type: 'external_account' })).toBeUndefined();
  expect(credentialProjectOf('nonsense')).toBeUndefined();
});

it('[R-PRV-033] a credential of another project, or one that cannot be read, is refused even when the target says staging', () => {
  const env = (credentialProjectId: string) => ({
    projectId: STAGING_PROJECT,
    credentialProjectId,
    environmentKind: 'staging',
    emulatorHost: undefined,
    live: true,
  });
  expect(productionRefusals(env(credentialProjectOf(wif('scheduler-prod')) ?? ''))).toHaveLength(1);
  expect(productionRefusals(env(''))).toHaveLength(1);
  expect(productionRefusals(env(credentialProjectOf(wif(STAGING_PROJECT)) ?? ''))).toEqual([]);
  expect(
    productionRefusals({ ...env(STAGING_PROJECT), environmentKind: 'production' }),
  ).toHaveLength(1);
});
