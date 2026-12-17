import { trialDatesValid } from '@scheduler/engine-identity';

/** The few Firestore calls the setup commands need, so a test can supply an in-memory one. */
export interface DocStore {
  doc(path: string): {
    get(): Promise<{ exists: boolean }>;
    set(data: object): Promise<unknown>;
  };
}

export interface BootstrapInput {
  readonly orgId: string;
  readonly tenantId: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly now?: () => Date;
}

const need = (env: BootstrapInput['env'], name: string): string => {
  const v = env[name];
  if (v === undefined || v === '') throw new Error(`${name} is required`);
  return v;
};

/**
 * Creates `system/environment` (staging) and the trial org once; an existing document is never
 * overwritten, so running it twice changes nothing. The dates, operator name and privacy contact
 * come from the workflow inputs; a trial longer than 120 days is refused (R-PRV-032).
 */
// @rule R-PRV-033
export async function bootstrapOrg(
  db: DocStore,
  i: BootstrapInput,
): Promise<Record<string, string>> {
  if (i.tenantId === '') throw new Error('TRIAL_TENANT_ID is required');
  const starts = new Date(need(i.env, 'TRIAL_STARTS'));
  const ends = new Date(need(i.env, 'TRIAL_ENDS'));
  if (
    !trialDatesValid({ trialStartsAt: starts, trialEndsAt: ends }, (i.now ?? (() => new Date()))())
  )
    throw new Error('the trial dates are not valid (at most 120 days)');
  const out: Record<string, string> = {};
  out['environment'] = await once(db, 'system/environment', { kind: 'staging' });
  out['org'] = await once(db, `orgs/${i.orgId}`, {
    slug: i.orgId,
    ssoTenantId: i.tenantId,
    ssoProviderId: '',
    ssoSubjectAttribute: '',
    status: 'active',
    kind: 'trial',
    signInMode: 'trial_sdsu',
    allowedEmailDomain: 'sdsu.edu',
    microsoftTenantId: null,
    microsoftItApprovalRef: null,
    trialStartsAt: starts,
    trialEndsAt: ends,
    surveysEnabled: false,
    scoreEnabled: false,
    overCapRequestsEnabled: false,
    operatorName: need(i.env, 'OPERATOR_NAME'),
    privacyContact: need(i.env, 'PRIVACY_CONTACT'),
  });
  return out;
}

/** One demo unit and one term, with no names, no students and no exams; the trial adds classes by hand. */
export async function seedDemo(db: DocStore, orgId: string): Promise<Record<string, string>> {
  const at = new Date().toISOString();
  const unit = {
    name: 'Computer Science (trial)',
    status: 'active',
    createdAt: at,
    updatedAt: at,
    updatedBy: 'seed',
  };
  return {
    unit: await once(db, `orgs/${orgId}/units/u-demo`, unit),
    term: await once(db, `orgs/${orgId}/terms/t-demo`, { name: 'Trial term' }),
  };
}

async function once(db: DocStore, path: string, data: object): Promise<string> {
  const ref = db.doc(path);
  if ((await ref.get()).exists) return 'kept';
  await ref.set(data);
  return 'created';
}
