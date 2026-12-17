import { UNCONFIGURED_MARKER } from './auth/unconfigured-auth';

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

/** A release must not still use the stand-in sign-in (H1: T2-017 supplies the real one). */
function signInProblems(files: GateInput['files']): string[] {
  return Object.entries(files)
    .filter(([, text]) => text.includes(UNCONFIGURED_MARKER))
    .map(([path]) => `${path} still uses the unconfigured sign-in (T2-017 supplies the real one)`);
}

/**
 * What stops a production build (T-57, R-SEC-060). `build` problems are a mock sign-in or mock
 * device token reachable from the built files, or a build not made in production mode. `legal`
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
  return {
    build,
    legal: [...legalProblems(input.legal, input.env), ...signInProblems(input.files)],
  };
}
