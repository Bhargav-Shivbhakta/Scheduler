import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import type { Disclosure } from './disclosure';
import type { AuditError } from './errors';
import { invalidInput, permissionDenied } from './errors';
import { requireId, requireInstant } from './paths';
import { ownerOnly } from './confirmation';
import { AUDIT_CATEGORY } from './retention';
import { copyOwn } from './sanitize';
import type { AuditPage, AuditQuery, AuditRecord, ListDeps } from './ports';
import { writeRead } from './read';
import { record } from './record';
import { denyAllFields } from './sanitize';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
const FILTER_KEYS = new Set([
  'unitId',
  'actorId',
  'actionPrefix',
  'from',
  'to',
  'pageSize',
  'cursor',
]);
const PREFIX = /^[a-z][A-Za-z0-9_.]{0,63}$/;
const DENIAL_CODES = new Set(['NOT_AUTHORIZED', 'MFA_REQUIRED', 'PERMISSION_DENIED']);

/** What an admin may filter the audit log by. `from` is inclusive, `to` is exclusive. */
export interface AuditFilter {
  readonly unitId?: string;
  readonly actorId?: string;
  /** Matches actions that start with this text, e.g. `slot.` or `slot.claimed`. */
  readonly actionPrefix?: string;
  readonly from?: string;
  readonly to?: string;
  /** 1 to 100; 50 when omitted. */
  readonly pageSize?: number;
  /** The `nextCursor` of the previous page. */
  readonly cursor?: string;
}

/**
 * The outcome of `list`. A refused call is a RESULT, not a throw, so the transaction that holds
 * the denial entry commits; the caller then throws `error` (use `unwrapList` after the commit).
 */
export type ListResult =
  | { readonly ok: true; readonly page: AuditPage }
  | { readonly ok: false; readonly error: AuditError };

/** The identity engine's access errors become denials; anything else is not a denial. */
function asDenied(error: unknown): AuditError {
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && DENIAL_CODES.has(code)) {
    return permissionDenied((error as Error).message);
  }
  throw invalidInput('The request is not valid.');
}

/** Unit admin of the filtered unit, or org admin of the organization; nobody else. */
function authorize(ctx: Ctx, unitId: string | undefined): AuditError | undefined {
  try {
    if (ctx.oa) requireRole(ctx, `orgs/${ctx.orgId}`, 'org_admin');
    else if (unitId === undefined) throw permissionDenied('Choose a unit to list.');
    else requireRole(ctx, `orgs/${ctx.orgId}/units/${unitId}`, 'unit_admin');
    return undefined;
  } catch (error) {
    return asDenied(error);
  }
}

function cleanPrefix(value: unknown): string {
  if (typeof value !== 'string' || !PREFIX.test(value))
    throw invalidInput('The action prefix is not valid.');
  return value;
}

function cleanCursor(value: unknown): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 512)
    throw invalidInput('The cursor is not valid.');
  return value;
}

function cleanFilter(raw: unknown): AuditQuery {
  const f = copyOwn(raw);
  if (f === undefined) throw invalidInput('The filter must be an object.');
  if (Object.keys(f).some((k) => !FILTER_KEYS.has(k)))
    throw invalidInput('The filter has a field that is not accepted.');
  const limit = f.pageSize === undefined ? DEFAULT_PAGE_SIZE : f.pageSize;
  if (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > MAX_PAGE_SIZE)
    throw invalidInput(`The page size must be 1 to ${MAX_PAGE_SIZE}.`);
  const query: Record<string, string | number> = { limit: limit as number };
  const checks: [string, (v: unknown) => string][] = [
    ['unitId', (v) => requireId(v, 'unit')],
    ['actorId', (v) => requireId(v, 'actor')],
    ['actionPrefix', cleanPrefix],
    ['from', (v) => requireInstant(v, 'start time')],
    ['to', (v) => requireInstant(v, 'end time')],
    ['cursor', cleanCursor],
  ];
  for (const [key, check] of checks) if (f[key] !== undefined) query[key] = check(f[key]);
  if (typeof query.from === 'string' && typeof query.to === 'string' && query.from >= query.to)
    throw invalidInput('The start time must be before the end time.');
  return query as unknown as AuditQuery;
}

/** One copy of the caller's context, read once, so a getter cannot change it between checks. */
function copyCtx(ctx: unknown): Ctx {
  const c = copyOwn(ctx);
  if (c === undefined) throw invalidInput('The caller is not valid.');
  return { ...c, units: copyOwn(c.units) ?? c.units } as unknown as Ctx;
}

function matchesFilter(i: AuditRecord, q: AuditQuery): boolean {
  return (
    (q.actorId === undefined || i.actorId === q.actorId) &&
    (q.actionPrefix === undefined || i.action.startsWith(q.actionPrefix)) &&
    (q.from === undefined || i.at >= q.from) &&
    (q.to === undefined || i.at < q.to)
  );
}

/**
 * Fail closed on a reader that returns too much, another unit's entries, or entries outside
 * the actor, prefix or time range asked for.
 */
function checkPage(page: AuditPage, query: AuditQuery): AuditPage {
  const items = Array.isArray(page?.items) ? (page.items as readonly AuditRecord[]) : null;
  if (items === null || items.length > query.limit)
    throw invalidInput('The audit reader returned an unexpected page.');
  if (query.unitId !== undefined && items.some((i) => i.unitId !== query.unitId))
    throw permissionDenied();
  if (!items.every((i) => matchesFilter(i, query)))
    throw invalidInput('The audit reader returned entries outside the filter.');
  const sorted = items
    .map(ownerOnly)
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  return page.nextCursor === undefined
    ? { items: sorted }
    : { items: sorted, nextCursor: page.nextCursor };
}

/** The disclosure for a page: the subjects and categories of the entries returned (R-PRV-025). */
function pageDisclosure(ctx: Ctx, page: AuditPage): Disclosure {
  const subjects = new Set(page.items.flatMap((i) => i.subjectIds ?? []));
  const categories = new Set(page.items.flatMap((i) => i.categories ?? []));
  return {
    subjectIds: [...subjects],
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'list',
    categories: categories.size > 0 ? [...categories] : [AUDIT_CATEGORY],
  };
}

/**
 * Lists audit entries, newest first, one page at a time. Only the unit admin of the filtered
 * unit or the organization admin may call it (a unit admin must name the unit).
 *
 * A successful call logs the disclosure (subjects of the returned entries) in `deps.tx`; if that
 * fails, no entries come back. A refused call buffers a `list.denied` entry in `deps.tx` and
 * RETURNS `{ ok: false, error }` instead of throwing, so the transaction commits and the denial
 * entry persists; the caller commits first and then throws the error (`unwrapList`).
 * Malformed input still throws INVALID_INPUT and logs nothing.
 */
// @rule R-PRV-024
// @rule R-PRV-025
// @rule R-SEC-048
export async function list(rawCtx: Ctx, filter: AuditFilter, deps: ListDeps): Promise<ListResult> {
  const ctx = copyCtx(rawCtx);
  const orgId = requireId(ctx.orgId, 'organization');
  const query = cleanFilter(filter);
  const unit = query.unitId === undefined ? '' : `/units/${query.unitId}`;
  const target = `orgs/${orgId}${unit}/audit`;
  const denied = authorize(ctx, query.unitId);
  if (denied !== undefined) {
    const entry = { actorId: ctx.pid, action: 'list.denied', target, categories: [AUDIT_CATEGORY] };
    await record(deps.tx, orgId, entry, { ...deps, allowField: denyAllFields });
    return { ok: false, error: denied };
  }
  const page = checkPage(await deps.reader.query(orgId, query), query);
  await writeRead(deps.tx, ctx, target, pageDisclosure(ctx, page), deps);
  return { ok: true, page };
}

/** Call AFTER the transaction has committed: returns the page, or throws the denial. */
export function unwrapList(result: ListResult): AuditPage {
  if (!result.ok) throw result.error;
  return result.page;
}
