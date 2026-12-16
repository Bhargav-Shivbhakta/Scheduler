import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { AuditError, invalidInput, permissionDenied } from './errors';
import { requireId, requireInstant } from './paths';
import type { AuditPage, AuditQuery, AuditRecord, ListDeps } from './ports';
import { withAuditedRead } from './read';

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

/** Re-throws the identity engine's access errors as this engine's typed error. */
function asDenied(error: unknown): never {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'NOT_AUTHORIZED' || code === 'MFA_REQUIRED')
    throw permissionDenied((error as Error).message);
  throw error instanceof AuditError ? error : invalidInput('The request is not valid.');
}

/** Unit admin of the filtered unit, or org admin of the organization; nobody else. */
function authorize(ctx: Ctx, unitId: string | undefined): void {
  try {
    if (ctx.oa) requireRole(ctx, `orgs/${ctx.orgId}`, 'org_admin');
    else if (unitId === undefined) throw permissionDenied('Choose a unit to list.');
    else requireRole(ctx, `orgs/${ctx.orgId}/units/${unitId}`, 'unit_admin');
  } catch (error) {
    asDenied(error);
  }
}

function cleanFilter(raw: unknown): AuditQuery {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw invalidInput('The filter must be an object.');
  const f = raw as Record<string, unknown>;
  if (Object.keys(f).some((k) => !FILTER_KEYS.has(k)))
    throw invalidInput('The filter has a field that is not accepted.');
  const limit = f.pageSize === undefined ? DEFAULT_PAGE_SIZE : f.pageSize;
  if (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > MAX_PAGE_SIZE)
    throw invalidInput(`The page size must be 1 to ${MAX_PAGE_SIZE}.`);
  const query: Record<string, string | number> = { limit: limit as number };
  const checks: [string, (v: unknown) => string][] = [
    ['unitId', (v) => requireId(v, 'unit')],
    ['actorId', (v) => requireId(v, 'actor')],
    ['actionPrefix', (v) => cleanPrefix(v)],
    ['from', (v) => requireInstant(v, 'start time')],
    ['to', (v) => requireInstant(v, 'end time')],
    ['cursor', (v) => cleanCursor(v)],
  ];
  for (const [key, check] of checks) if (f[key] !== undefined) query[key] = check(f[key]);
  if (typeof query.from === 'string' && typeof query.to === 'string' && query.from >= query.to)
    throw invalidInput('The start time must be before the end time.');
  return query as unknown as AuditQuery;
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

/** Fail closed on a reader that returns too much, or another unit's entries. */
function checkPage(page: AuditPage, query: AuditQuery): AuditPage {
  const items = Array.isArray(page?.items) ? (page.items as readonly AuditRecord[]) : null;
  if (items === null || items.length > query.limit)
    throw invalidInput('The audit reader returned an unexpected page.');
  if (query.unitId !== undefined && items.some((i) => i.unitId !== query.unitId))
    throw permissionDenied();
  const sorted = [...items].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  return page.nextCursor === undefined
    ? { items: sorted }
    : { items: sorted, nextCursor: page.nextCursor };
}

/**
 * Lists audit entries, newest first, one page at a time. Only the unit admin of the filtered
 * unit or the organization admin may call it (a unit admin must name the unit). The call is
 * itself logged as a read in the same transaction (`deps.tx`); if that fails, no entries come back.
 */
// @rule R-SEC-031
// @rule R-PRV-024
export async function list(ctx: Ctx, filter: AuditFilter, deps: ListDeps): Promise<AuditPage> {
  const orgId = requireId(ctx?.orgId, 'organization');
  const query = cleanFilter(filter);
  authorize(ctx, query.unitId);
  const unit = query.unitId === undefined ? '' : `/units/${query.unitId}`;
  return withAuditedRead(
    deps.tx,
    ctx,
    `orgs/${orgId}${unit}/audit`,
    'list audit log',
    async () => checkPage(await deps.reader.query(orgId, query), query),
    deps,
  );
}
