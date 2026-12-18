import { record } from '@scheduler/engine-audit';
import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { invalid } from './api-common';
import type { ApiRuntimes } from './api-common';

/** Fixed sentence for every refusal here, whether or not the unit exists (P-44). */
export const refusal = (): IdentityError =>
  new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');

export interface OrgInfo {
  readonly kind: 'live' | 'demo' | 'trial';
  readonly trialEndsAt: string | null;
}

/** The organization's kind as a screen names it; an unknown or missing kind reads as `live`. */
export async function orgInfo(rt: ApiRuntimes, orgId: string): Promise<OrgInfo> {
  const org = await rt.booking.snapshot((r) =>
    r.get<{ kind?: unknown; trialEndsAt?: unknown }>(`orgs/${orgId}`),
  );
  const kind = org?.kind === 'trial' ? 'trial' : org?.kind === 'demo' ? 'demo' : 'live';
  const ends = org?.trialEndsAt;
  return { kind, trialEndsAt: typeof ends === 'string' ? ends : null };
}

const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;

/** The org and unit of a full unit path; anything else is INVALID_INPUT. */
export function parseUnit(unitPath: unknown): { orgId: string; unitId: string } {
  const m = typeof unitPath === 'string' ? UNIT.exec(unitPath) : null;
  if (m === null) throw invalid();
  return { orgId: m[1] as string, unitId: m[2] as string };
}

/** The caller administers this unit: same org, unit_admin role, and not a records-only session. */
export function isUnitAdmin(ctx: Ctx, unitPath: string): boolean {
  const { orgId, unitId } = parseUnit(unitPath);
  return (
    orgId === ctx.orgId && ctx.recordsOnly !== true && !!ctx.units[unitId]?.includes('unit_admin')
  );
}

/** Writes a refused read to the audit log in its own transaction, never naming another org's path. */
export async function auditRefused(
  rt: ApiRuntimes,
  ctx: Ctx,
  target: string,
  category: string,
  code: string,
): Promise<void> {
  const own = target.startsWith(`orgs/${ctx.orgId}/`);
  const entry = {
    actorId: ctx.pid,
    action: 'read.denied',
    target: own ? target : `orgs/${ctx.orgId}`,
    categories: [category],
    reason: code,
  };
  await rt.booking.transact((scope) =>
    record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: () => true }),
  );
}

/** Refuses and audits the refusal (L18-9), then throws the one fixed answer. */
export async function requireUnitAdmin(
  rt: ApiRuntimes,
  ctx: Ctx,
  unitPath: string,
  category: string,
): Promise<void> {
  if (isUnitAdmin(ctx, unitPath)) return;
  await auditRefused(rt, ctx, unitPath, category, 'NOT_AUTHORIZED');
  throw refusal();
}

/** A cursor names its kind and unit, so one issued for another unit or org is refused (L18-12). */
export function encodeCursor(kind: string, unitPath: string, key: readonly string[]): string {
  return Buffer.from(JSON.stringify([kind, unitPath, ...key])).toString('base64url');
}

export function decodeCursor(
  raw: unknown,
  kind: string,
  unitPath: string,
  parts: number,
): string[] | undefined {
  if (raw === undefined) return undefined;
  try {
    const list: unknown = JSON.parse(Buffer.from(String(raw), 'base64url').toString('utf8'));
    const ok =
      Array.isArray(list) &&
      list.length === parts + 2 &&
      list[0] === kind &&
      list[1] === unitPath &&
      list.slice(2).every((x) => typeof x === 'string' && x !== '');
    if (ok) return (list as string[]).slice(2);
  } catch {
    // falls through to the one fixed refusal
  }
  return undefined;
}

/** The fixed id shown for a person with no display name: the end of the internal random id (L18-7). */
export function fallbackName(pid: string, length = 4): string {
  return `ISA ${pid.slice(-length)}`;
}

const LENGTHS = [4, 6, 10, Number.MAX_SAFE_INTEGER];

/**
 * Display names for a set of people. A name with an `@` counts as missing. A person with no name
 * shows 4 characters of their id; if that would equal another row's fallback, or a real name in
 * the response, the longer form is used (L18-7).
 */
export function displayNames(
  people: readonly { pid: string; name: string | undefined; removed?: boolean }[],
): Map<string, string> {
  const real = (p: { name: string | undefined }) =>
    p.name !== undefined && !p.name.includes('@') ? p.name : undefined;
  const taken = new Set(people.map((p) => real(p)).filter((n) => n !== undefined));
  const bare = people.filter((p) => real(p) === undefined && p.removed !== true);
  const out = new Map<string, string>();
  for (const p of people) {
    if (p.removed === true) out.set(p.pid, 'Removed tester');
    else if (real(p) !== undefined) out.set(p.pid, real(p) as string);
  }
  for (const p of bare) {
    const free = LENGTHS.find((n) => {
      const cand = fallbackName(p.pid, n);
      return !taken.has(cand) && bare.every((q) => q === p || fallbackName(q.pid, n) !== cand);
    });
    out.set(p.pid, fallbackName(p.pid, free ?? Number.MAX_SAFE_INTEGER));
  }
  return out;
}

/** An ordinary audit entry for a read: who, which unit and what kind; no subjects, no values (L18-2). */
export async function auditRead(
  rt: ApiRuntimes,
  ctx: Ctx,
  target: string,
  category: string,
  action: string,
): Promise<void> {
  const entry = { actorId: ctx.pid, action, target, categories: [category] };
  await rt.booking.transact((scope) =>
    record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: () => false }),
  );
}
