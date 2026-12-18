export interface FirebaseWebConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  /** The Identity Platform tenant of the trial; empty outside the trial (not required). */
  readonly tenantId: string;
  readonly appCheckSiteKey: string;
  readonly orgName: string;
  readonly timeZone: string;
}

type Env = Readonly<Record<string, unknown>>;
const get = (env: Env, key: string): string => String(env[key] ?? '').trim();

/**
 * The build's Firebase settings, or undefined when any needed one is missing. The web API key is a
 * public identifier, not a secret (it is in every page of the app); real protection is App Check,
 * the blocking functions and the rules.
 */
export function readFirebaseConfig(env: Env): FirebaseWebConfig | undefined {
  const config = {
    apiKey: get(env, 'VITE_FIREBASE_API_KEY'),
    authDomain: get(env, 'VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: get(env, 'VITE_FIREBASE_PROJECT_ID'),
    tenantId: get(env, 'VITE_TRIAL_TENANT_ID'),
    appCheckSiteKey: get(env, 'VITE_APPCHECK_SITE_KEY'),
    orgName: get(env, 'VITE_UNIVERSITY_NAME'),
    timeZone: get(env, 'VITE_ORG_TIMEZONE') || 'America/Los_Angeles',
  };
  // The tenant is the trial's only; a production build has none and signs in at project level.
  const needed = [config.apiKey, config.authDomain, config.projectId];
  return needed.some((v) => v === '') || config.appCheckSiteKey === '' ? undefined : config;
}
