import {
  emailHmac,
  normalizeSdsuEmail,
  pepperCanary,
  trialDatesValid,
} from '@scheduler/engine-identity';

/** The few Firestore calls the setup commands need, so a test can supply an in-memory one. */
export interface DocStore {
  doc(path: string): {
    get(): Promise<{ exists: boolean; data(): object | undefined }>;
    set(data: object, options?: { merge: boolean }): Promise<unknown>;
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
  for (const name of ['PLATFORM_OWNER_SDSU_EMAIL', 'DATA_ACCESS_LOGS_ON', 'TRIAL_LINK_PEPPER'])
    need(i.env, name);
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
  Object.assign(out, await provisionOwner(db, i));
  return out;
}

/**
 * The owner list on its own (T-83): the HMAC of the owner's address in
 * `system/platformOwners.testerEmailHmacs`. Allowed in every project, because the role-grant check
 * fails closed until it is set; the staging guards of the trial do not apply to it. It stores the
 * HMAC only and never changes `uids`.
 */
// @rule R-ACC-023
export async function setOwnerList(
  db: DocStore,
  env: BootstrapInput['env'],
): Promise<Record<string, string>> {
  const owner = normalizeSdsuEmail(need(env, 'PLATFORM_OWNER_SDSU_EMAIL').trim().toLowerCase());
  if (owner === undefined)
    throw new Error('PLATFORM_OWNER_SDSU_EMAIL must be an @sdsu.edu address');
  const pepper = need(env, 'TRIAL_LINK_PEPPER');
  const hmac = emailHmac(pepper, owner);
  await db
    .doc('system/platformOwners')
    .set({ testerEmailHmacs: [hmac], pepperCanary: pepperCanary(pepper) }, { merge: true });
  return { owners: 'set' };
}

/** True only when the list is non-empty and its canary matches the pepper in this environment. */
// @rule R-ACC-027
export async function verifyOwnerList(db: DocStore, env: BootstrapInput['env']): Promise<boolean> {
  const snap = await db.doc('system/platformOwners').get();
  const doc = snap.data() as { testerEmailHmacs?: unknown; pepperCanary?: unknown } | undefined;
  const listed = Array.isArray(doc?.testerEmailHmacs) && doc.testerEmailHmacs.length > 0;
  return listed && doc?.pepperCanary === pepperCanary(need(env, 'TRIAL_LINK_PEPPER'));
}

/**
 * The owner's own address, as an HMAC, goes into `system/platformOwners.testerEmailHmacs` (P-67,
 * R-ACC-023) and the dates trial gate item 9 needs go into `system/trialGate`. Only the HMAC is
 * stored, never the address. Safe to repeat: the same input writes the same list.
 */
// @rule R-ACC-023
async function provisionOwner(db: DocStore, i: BootstrapInput): Promise<Record<string, string>> {
  const owner = normalizeSdsuEmail(need(i.env, 'PLATFORM_OWNER_SDSU_EMAIL').trim().toLowerCase());
  if (owner === undefined)
    throw new Error('PLATFORM_OWNER_SDSU_EMAIL must be an @sdsu.edu address');
  const logsOn = new Date(need(i.env, 'DATA_ACCESS_LOGS_ON'));
  const now = (i.now ?? (() => new Date()))();
  if (Number.isNaN(logsOn.getTime()) || logsOn.getTime() > now.getTime())
    throw new Error('DATA_ACCESS_LOGS_ON must be a date that has passed');
  const smsOff = i.env['OWNER_SMS_OFF_ON'];
  await setOwnerList(db, i.env);
  await db.doc('system/trialGate').set(
    {
      ownerListSetAt: now.toISOString(),
      dataAccessLogsOnAt: logsOn.toISOString(),
      ...(smsOff === undefined || smsOff === ''
        ? {}
        : { ownerSmsOffAt: new Date(smsOff).toISOString() }),
    },
    { merge: true },
  );
  return { owners: 'set', gate: 'set' };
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
