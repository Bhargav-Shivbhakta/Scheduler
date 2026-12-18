import {
  addTemporary,
  endEarly,
  extendAccess,
  IdentityError,
  isIdentityError,
  resolveSessionChecked,
  reopenAccess,
  setTermAccessEnd,
} from '@scheduler/engine-identity';
import type { Ctx, TrialOffFeature, Written } from '@scheduler/engine-identity';
import type { AccessChanged } from '@scheduler/engine-identity';
import type { BookingRuntime } from '@scheduler/engine-booking';
import { writeTrail } from './audit-trail';
import type { HandlerDeps } from './audit-trail';
import type { Runtime } from './identity-handlers';
import { queueNotice, eventKey, parseUnitPath } from './access-queue';
import { releaseAndTell } from './access-release';
import { engineReason } from '@scheduler/pack-proctoring';
import type { AccessSource } from './access-source';
import { requireUnitRole, termLimit } from './access-guard';
import { sessionWithTrialOff } from './trial-features';

export interface AccessRuntimes {
  readonly identity: Runtime;
  readonly booking: BookingRuntime;
  readonly source: AccessSource;
}

/** The request splits into the unit's full path and the engine's own fields. */
export function splitRequest(data: unknown): { unitPath: string; rest: Record<string, unknown> } {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const { unitPath, ...rest } = (ok ? data : {}) as Record<string, unknown>;
  return { unitPath: String(unitPath), rest };
}

/** Records a refusal with its code, in its own transaction (the refused one rolled back). */
async function auditRefusal(
  rt: AccessRuntimes,
  rawToken: unknown,
  unitPath: string,
  what: string,
  error: unknown,
) {
  if (!isIdentityError(error)) return;
  try {
    await rt.identity.transact(async (deps) => {
      const ctx = await resolveSessionChecked(rawToken, deps);
      const unit = parseUnitPath(unitPath);
      if (unit.orgId !== ctx.orgId) return;
      const at = deps.now().toISOString();
      const audit = [
        {
          actorId: ctx.pid,
          action: 'access.refused',
          target: unitPath,
          before: null,
          after: { reason: error.code, kind: what },
          at,
        },
      ];
      await writeTrail(deps, ctx.orgId, { audit, events: [] });
    });
  } catch {
    // A refusal that cannot be written down must not hide the refusal itself.
  }
}

type Step<T> = (
  ctx: Ctx,
  unitPath: string,
  rest: Record<string, unknown>,
  deps: HandlerDeps,
) => Promise<Written<T>>;

/** Adding, extending and reopening temporary access are off in a trial org (L14-3, R-PRV-032). */
const TRIAL_OFF: Readonly<Record<string, TrialOffFeature | undefined>> = {
  add: 'temporaryWorkers',
  extend: 'temporaryWorkers',
  reopen: 'temporaryWorkers',
};

/** One coordinator action: session, engine change, audit trail and queued notices in one transaction. */
async function act<T>(
  rt: AccessRuntimes,
  rawToken: unknown,
  data: unknown,
  what: string,
  step: Step<T>,
  after: (value: T, ctx: Ctx, unitPath: string, deps: HandlerDeps) => Promise<void> = () =>
    Promise.resolve(),
): Promise<T> {
  const { unitPath, rest: raw } = splitRequest(data);
  const rest = 'reason' in raw ? { ...raw, reason: engineReason(raw['reason']) } : raw;
  try {
    return await rt.identity.transact(async (deps) => {
      const ctx = await sessionWithTrialOff(rawToken, deps, TRIAL_OFF[what]);
      requireUnitRole(ctx, unitPath, 'unit_admin');
      const written = await step(ctx, unitPath, rest, deps);
      await writeTrail(deps, ctx.orgId, written);
      await after(written.value, ctx, unitPath, deps);
      return written.value;
    });
  } catch (error) {
    await auditRefusal(rt, rawToken, unitPath, what, error);
    throw error;
  }
}

const unitIdOf = (unitPath: string): string => parseUnitPath(unitPath).unitId;

/** The 7-day notice goes at once when the new end is already within 7 days (R-NOT-050). */
async function endingNow(deps: HandlerDeps, orgId: string, unitPath: string, c: AccessChanged) {
  if (!c.noticeNow) return;
  const unitId = unitIdOf(unitPath);
  const key = eventKey('ending', unitId, c.endsAt);
  await queueNotice(deps, orgId, { kind: 'access_ending', key, recipientId: c.personId, unitId });
}

/** Callable `access.addTemporary`: the coordinator adds a temporary proctor after the HR attestation. */
// @rule R-ACC-032
export const accessAddTemporary = (rawToken: unknown, data: unknown, rt: AccessRuntimes) =>
  act(rt, rawToken, data, 'add', async (ctx, unitPath, rest, deps) =>
    addTemporary(ctx, unitPath, rest, termLimit(rt, ctx.orgId), deps),
  );

/** Callable `access.extend`: a later end, no later than the term's last day (P-68), with a fixed reason. */
// @rule R-ACC-033
export const accessExtend = (rawToken: unknown, data: unknown, rt: AccessRuntimes) =>
  act(
    rt,
    rawToken,
    data,
    'extend',
    async (ctx, unitPath, rest, deps) =>
      extendAccess(ctx, unitPath, rest, termLimit(rt, ctx.orgId), deps),
    async (c, ctx, unitPath, deps) => {
      const unitId = unitIdOf(unitPath);
      const key = eventKey('extended', unitId, c.version);
      await queueNotice(deps, ctx.orgId, {
        kind: 'access_extended',
        key,
        recipientId: c.personId,
        unitId,
      });
      await endingNow(deps, ctx.orgId, unitPath, c);
    },
  );

/** Callable `access.reopen`: ended access gets a new window starting now; released shifts stay released. */
// @rule R-ACC-033
export const accessReopen = (rawToken: unknown, data: unknown, rt: AccessRuntimes) =>
  act(
    rt,
    rawToken,
    data,
    'reopen',
    async (ctx, unitPath, rest, deps) =>
      reopenAccess(ctx, unitPath, rest, termLimit(rt, ctx.orgId), deps),
    async (c, ctx, unitPath, deps) => {
      const unitId = unitIdOf(unitPath);
      const key = eventKey('reopened', unitId, c.version);
      await queueNotice(deps, ctx.orgId, {
        kind: 'access_reopened',
        key,
        recipientId: c.personId,
        unitId,
      });
      await endingNow(deps, ctx.orgId, unitPath, c);
    },
  );

/** Callable `access.endEarly`: a nearer end; shifts from then on are released at once. */
// @rule R-ACC-033
export async function accessEndEarly(rawToken: unknown, data: unknown, rt: AccessRuntimes) {
  const changed = await act(rt, rawToken, data, 'endEarly', (ctx, unitPath, rest, deps) =>
    endEarly(ctx, unitPath, rest, deps),
  );
  const { unitPath } = splitRequest(data);
  await releaseAndTell(rt, parseUnitPath(unitPath).orgId, unitPath, changed);
  return changed;
}

/** Callable `access.setTermEnd`: the unit's last access day for a term; re-applying it is a separate paged call. */
// @rule R-ACC-031
export const accessSetTermEnd = (rawToken: unknown, data: unknown, rt: AccessRuntimes) =>
  act(rt, rawToken, data, 'termEnd', async (ctx, unitPath, rest, deps) => {
    const { orgId } = parseUnitPath(unitPath);
    const termId = String(rest['termId']);
    const termEndsOn = await rt.source.termEndsOn(orgId, termId);
    if (termEndsOn === null) throw new IdentityError('INVALID_INPUT', 'The term is not valid.');
    const zone = await rt.source.zoneOf(orgId);
    const lastEventOn = await rt.source.lastEventOn(unitPath, termId, zone);
    return setTermAccessEnd(ctx, unitPath, rest, { termEndsOn, lastEventOn }, deps);
  });
