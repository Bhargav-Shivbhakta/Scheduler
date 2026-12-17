import { ImportError, invalid } from './errors';
import { MAX_TERMS } from './limits';
import { orgPath, policyPath, termPath, termsOf, unitOf } from './paths';
import type { ImportScope } from './ports';

export interface TermInput {
  readonly name: string;
  readonly startsOn: string;
  readonly endsOn: string;
}

export interface Preflight {
  readonly domains: readonly string[];
  readonly term: TermInput;
  readonly newTerm: boolean;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string =>
  typeof v === 'string' && DATE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export function cleanTerm(raw: unknown): TermInput | undefined {
  if (raw === undefined) return undefined;
  const t = raw as Record<string, unknown> | null;
  const name = typeof t?.name === 'string' ? t.name.trim() : '';
  if (name.length < 1 || name.length > 60) throw invalid('The term name is not valid.');
  if (!isDate(t?.startsOn) || !isDate(t?.endsOn) || t.endsOn < t.startsOn)
    throw invalid('The term dates are not valid.');
  return { name, startsOn: t.startsOn, endsOn: t.endsOn };
}

/** Terms never overlap (T-36 (4)): any date shared with another term is refused. */
export async function requireNoOverlap(
  s: ImportScope,
  orgId: string,
  termId: string,
  term: TermInput,
): Promise<void> {
  const all = await s.tx.list<TermInput>(termsOf(orgId), MAX_TERMS + 1);
  if (all.length > MAX_TERMS)
    throw new ImportError('TERM_OVERLAP', 'There are too many terms to check.');
  const clash = all.some(
    (o) => o.id !== termId && term.startsOn <= o.data.endsOn && o.data.startsOn <= term.endsOn,
  );
  if (clash) throw new ImportError('TERM_OVERLAP', 'This term overlaps another term.');
}

/** The grading default must be present and within the organization's soft weekly limit. */
export async function requireGradingDefault(
  s: ImportScope,
  orgId: string,
  value: unknown,
): Promise<number> {
  const policy = await s.tx.get<{ softWeeklyMinutes?: unknown }>(policyPath(orgId));
  const soft = policy?.softWeeklyMinutes;
  const ok = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (!ok || typeof soft !== 'number' || value > soft)
    throw new ImportError('GRADING_DEFAULT_INVALID', 'The default grading minutes are not valid.');
  return value;
}

const DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

/**
 * Nothing is imported until the organization's data agreement is recorded (I9-9) and its email
 * domains are set (I9-10). Returns the allow-listed domains.
 */
export async function requireOrg(s: ImportScope, orgId: string, unitId: string): Promise<string[]> {
  const org = await s.tx.get<Record<string, unknown>>(orgPath(orgId));
  if (org === undefined) throw invalid('This organization does not exist.');
  const signed = org['agreementSignedAt'];
  if (!(signed instanceof Date) && typeof signed !== 'string')
    throw new ImportError('AGREEMENT_REQUIRED', 'The data agreement is not recorded yet.');
  const domains = org['allowedEmailDomains'];
  const ok =
    Array.isArray(domains) &&
    domains.length > 0 &&
    domains.every((d) => typeof d === 'string' && DOMAIN.test(d));
  if (!ok) throw new ImportError('DOMAINS_NOT_SET', 'The organization email domains are not set.');
  const unit = await s.tx.get<{ status?: unknown }>(unitOf(orgId, unitId));
  if (unit?.status !== 'active') throw invalid('That unit does not exist.');
  return domains as string[];
}

export async function loadTerm(
  s: ImportScope,
  orgId: string,
  termId: string,
  given: TermInput | undefined,
): Promise<{ term: TermInput; newTerm: boolean }> {
  const stored = await s.tx.get<TermInput>(termPath(orgId, termId));
  const picked = stored ?? given;
  if (picked === undefined) throw invalid('The term is not set up yet.');
  const term = { name: picked.name, startsOn: picked.startsOn, endsOn: picked.endsOn };
  if (stored === undefined) await requireNoOverlap(s, orgId, termId, term);
  return { term, newTerm: stored === undefined };
}
