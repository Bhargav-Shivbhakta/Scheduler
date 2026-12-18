import { readFileSync } from 'node:fs';

/**
 * The project a credential file belongs to, read from the file itself and never from an
 * environment variable the caller can set: `project_id` of a service-account key, the project in
 * the service-account email of a Workload Identity file (`service_account_impersonation_url`),
 * or `quota_project_id` of user credentials. Undefined when it cannot be told (then the tool
 * refuses to run).
 */
// @rule R-PRV-033
export function credentialProjectOf(json: unknown): string | undefined {
  const c = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  if (typeof c['project_id'] === 'string' && c['project_id'] !== '') return c['project_id'];
  const url =
    typeof c['service_account_impersonation_url'] === 'string'
      ? c['service_account_impersonation_url']
      : '';
  const m = /serviceAccounts\/[^/@:]+@([a-z0-9-]+)\.iam\.gserviceaccount\.com/.exec(url);
  if (m?.[1] !== undefined) return m[1];
  const quota = c['quota_project_id'];
  return typeof quota === 'string' && quota !== '' ? quota : undefined;
}

/** Reads `GOOGLE_APPLICATION_CREDENTIALS` (set by the auth action); undefined if absent or unreadable. */
export function credentialProject(env: NodeJS.ProcessEnv): string | undefined {
  const path = env['GOOGLE_APPLICATION_CREDENTIALS'];
  if (path === undefined || path === '') return undefined;
  try {
    return credentialProjectOf(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return undefined;
  }
}
