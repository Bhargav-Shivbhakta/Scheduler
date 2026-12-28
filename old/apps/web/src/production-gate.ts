import { readFirebaseConfig } from './auth/firebase-config';

export interface LegalConfig {
  readonly draft: boolean;
  readonly operator: string;
  readonly privacyContact: string;
  readonly placeholders: readonly string[];
}

export interface GateInput {
  readonly legal: LegalConfig;
  /** The text of every built file, by path. */
  readonly files: Readonly<Record<string, string>>;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The JSON `owner-list-verify` wrote in the release workflow, when it ran. */
  readonly ownerListProof?: unknown;
  readonly now?: number;
}

/** University names that are stand-ins (CI used to fall back to the first one). */
export const PLACEHOLDER_UNIVERSITIES: readonly string[] = ['Example University'];

/** Text that only mock code contains (`__schedulerMock` also catches `__schedulerMockAuth`). A production build must not hold any of it. */
export const MOCK_MARKERS = ['mock-fcm-token', '__schedulerMock', 'isa@example.edu'] as const;

export interface GateResult {
  /** Always fatal: the build is not a production build, or holds mock code. */
  readonly build: string[];
  /** Fatal when releasing: draft notices or placeholder operator details remain. */
  readonly legal: string[];
  /** Fatal when releasing: the owner list and its canary were not confirmed by the deploy step. */
  readonly ownerList: string[];
  /** Fatal when releasing: the privacy contact is not one real value everywhere. */
  readonly contact: string[];
}

/**
 * One privacy contact (R-PRV-034): the functions read `PRIVACY_CONTACT`, the web build reads
 * `VITE_PRIVACY_CONTACT` and `legal-config.json`; the release step sets the first two from one
 * repository variable, and all three must be equal and not a placeholder.
 */
// @rule R-PRV-034
export function contactProblems(legal: LegalConfig, env: GateInput['env']): string[] {
  const fns = (env['PRIVACY_CONTACT'] ?? '').trim();
  const web = (env['VITE_PRIVACY_CONTACT'] ?? '').trim();
  const file = legal.privacyContact.trim();
  const bad = (v: string) => v === '' || legal.placeholders.includes(v);
  if ([fns, web, file].some(bad))
    return [
      'PRIVACY_CONTACT, VITE_PRIVACY_CONTACT and legal.privacyContact must all be set and not placeholders',
    ];
  if (fns !== web || web !== file)
    return [
      'the privacy contact differs between PRIVACY_CONTACT, VITE_PRIVACY_CONTACT and legal.privacyContact',
    ];
  return [];
}

/** The legal and placeholder problems (T-57): they block go-live, not an ordinary branch build. */
function legalProblems(legal: LegalConfig, env: GateInput['env']): string[] {
  const out: string[] = [];
  if (legal.draft)
    out.push(
      'legal.draft is true: the notices are drafts pending Legal (P-58: the operator is the founder as an individual until a company exists)',
    );
  for (const field of ['operator', 'privacyContact'] as const) {
    const value = legal[field].trim();
    if (value === '' || legal.placeholders.includes(value)) {
      out.push(`legal.${field} is still a placeholder (P-58: Legal supplies the operator wording)`);
    }
  }
  const university = (env['VITE_UNIVERSITY_NAME'] ?? '').trim();
  if (university === '' || PLACEHOLDER_UNIVERSITIES.includes(university)) {
    out.push('VITE_UNIVERSITY_NAME is empty or a placeholder: set the real university name');
  }
  return out;
}

/**
 * Production host and admin grants depend on the owner list and its canary (R-ACC-023, R-ACC-027).
 * The build cannot read Firestore, so the release workflow runs `owner-list-verify` against the
 * release project and hands the gate its proof file (`ok`, `project`, `at`); a release without a
 * passing proof for `RELEASE_PROJECT_ID` made within 24 hours * fails.
 */
// @rule R-ACC-027
function ownerListProblems(input: GateInput): string[] {
  const proof = input.ownerListProof as
    { ok?: unknown; project?: unknown; at?: unknown } | null | undefined;
  const project = (input.env['RELEASE_PROJECT_ID'] ?? '').trim();
  const at = typeof proof?.at === 'string' ? Date.parse(proof.at) : Number.NaN;
  const now = input.now ?? Date.now();
  const fresh = !Number.isNaN(at) && at <= now && now - at <= 24 * 3_600_000;
  if (proof?.ok === true && project !== '' && proof.project === project && fresh) return [];
  return [
    'the owner-list-verify proof is missing, failed, for another project or older than 24 hours: the release workflow must run it against the release project before the check',
  ];
}

/**
 * A real build must carry the real sign-in (H1, T2-017): every Firebase setting present in the
 * build's environment, and the web API key actually inlined in a built file. Without them the seam
 * falls back to the sign-in that signs nobody in, so the build is refused.
 */
// @rule R-SEC-060
function signInProblems(files: GateInput['files'], env: GateInput['env']): string[] {
  const config = readFirebaseConfig(env);
  if (config === undefined)
    return [
      'the Firebase sign-in settings are incomplete (VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_APPCHECK_SITE_KEY): this build cannot sign anyone in',
    ];
  if (!Object.values(files).some((text) => text.includes(config.apiKey)))
    return ['the Firebase settings are not in the built files: this build cannot sign anyone in'];
  return [];
}

/**
 * What stops a production build (T-57, R-SEC-060). `build` problems are a mock sign-in or mock
 * device token reachable from the built files, a build not made in production mode, or a build
 * without the real sign-in. `legal`
 * problems are draft notices and placeholder operator details. One sentence per problem.
 */
// @rule R-SEC-060
export function productionProblems(input: GateInput): GateResult {
  const build: string[] = [];
  if (input.env['VITE_API_MODE'] !== 'http') {
    build.push('VITE_API_MODE is not http: this is not a production build');
  }
  for (const [path, text] of Object.entries(input.files)) {
    for (const marker of MOCK_MARKERS) {
      if (text.includes(marker)) build.push(`${path} contains mock code (${marker})`);
    }
  }
  build.push(...signInProblems(input.files, input.env));
  return {
    build,
    legal: legalProblems(input.legal, input.env),
    ownerList: ownerListProblems(input),
    contact: contactProblems(input.legal, input.env),
  };
}
