/** The only project the trial tools may touch (P-65). Production is never on this list. */
export const STAGING_PROJECT = 'scheduler-9f248';
export const CONFIRM_TEXT = 'DELETE SDSU (trial)';

export interface TrialToolEnv {
  readonly projectId: string;
  /** The project of the credentials in use. */
  readonly credentialProjectId: string;
  /** `system/environment.kind`, or undefined when missing. */
  readonly environmentKind: string | undefined;
  readonly emulatorHost: string | undefined;
  readonly live: boolean;
}

/**
 * Fail closed: every check must pass or the tool exits non-zero before any write (spec §2).
 * Returns the list of failed checks (empty when it may run).
 */
// @rule R-PRV-033
export function productionRefusals(env: TrialToolEnv): string[] {
  const out: string[] = [];
  if (env.projectId !== STAGING_PROJECT) out.push('the project is not the staging project');
  if (env.credentialProjectId !== env.projectId)
    out.push('the credentials belong to another project');
  if (env.environmentKind !== 'staging')
    out.push('system/environment is missing or is not staging');
  if (env.emulatorHost !== undefined && env.emulatorHost !== '' && env.live)
    out.push('the emulator host is set together with --live');
  return out;
}

export interface Target {
  readonly orgId: string;
  readonly tenantId: string;
}

/**
 * The org and tenant a run works on, from variables only (no fallback). A rehearsal uses
 * `rehearsal-<org>` and its own tenant, and refuses when that tenant is unset or is the real one:
 * a rehearsal purge must never reach the real tenant's users (R-PRV-033, T-83).
 */
// @rule R-PRV-033
export function resolveTarget(
  env: Readonly<Record<string, string | undefined>>,
  rehearsal: boolean,
): Target {
  const org = (env['TRIAL_ORG_ID'] ?? '').trim();
  const tenant = (env['TRIAL_TENANT_ID'] ?? '').trim();
  const other = (env['TRIAL_REHEARSAL_TENANT_ID'] ?? '').trim();
  if (org === '') throw new Error('TRIAL_ORG_ID is required');
  if (tenant === '') throw new Error('TRIAL_TENANT_ID is required');
  if (other !== '' && other === tenant)
    throw new Error('the rehearsal tenant is the real trial tenant');
  if (!rehearsal) return { orgId: org, tenantId: tenant };
  if (other === '') throw new Error('TRIAL_REHEARSAL_TENANT_ID is required for a rehearsal');
  return { orgId: `rehearsal-${org}`, tenantId: other };
}

/** The one step that is allowed in every project: the credentials must be this project's own. */
export function ownerListRefusals(projectId: string, credentialProjectId: string): string[] {
  if (projectId === '') return ['the project is not set'];
  return credentialProjectId === projectId ? [] : ['the credentials belong to another project'];
}
