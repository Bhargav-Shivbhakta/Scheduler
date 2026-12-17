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
