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

/** Display names for a set of people; two that would collide both show 6 characters. */
export function displayNames(
  people: readonly { pid: string; name: string | undefined; removed?: boolean }[],
): Map<string, string> {
  const out = new Map<string, string>();
  const short = new Map<string, number>();
  for (const p of people) {
    if (p.name === undefined)
      short.set(fallbackName(p.pid), (short.get(fallbackName(p.pid)) ?? 0) + 1);
  }
  for (const p of people) {
    const base = fallbackName(p.pid);
    const clash = (short.get(base) ?? 0) > 1;
    const shown = p.removed ? 'Removed tester' : (p.name ?? fallbackName(p.pid, clash ? 6 : 4));
    out.set(p.pid, shown.includes('@') ? fallbackName(p.pid, clash ? 6 : 4) : shown);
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
