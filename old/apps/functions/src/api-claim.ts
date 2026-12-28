import {
  BookingError,
  REQUEST_REASONS,
  WORKER_TEXT_VERSION,
  claimAny,
  confirmEnrolment,
  confirmOverCap,
  isBookingError,
  releaseSlot,
  requestOverCap,
  withdrawOverCap,
} from '@scheduler/engine-booking';
import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { invalid, readInput, session, text } from './api-common';
import type { ApiRuntimes } from './api-common';
import { ownRequests } from './api-requests';
import { fourWeeks, orgPolicyOf } from './api-weeks';

const OVER_CAP_KEYS = [
  'reasonCode',
  'otherCampusJob',
  'confirmedMaxGradingMinutes',
  'confirmationTextVersion',
];

/**
 * The over-20 confirmation the screen sends (C1b), turned into Booking's own input. Any other
 * wording version is refused (Legal C-13), and so is any extra or missing field.
 */
function overCapInput(raw: unknown) {
  const r = readInput(raw, OVER_CAP_KEYS);
  const max = r['confirmedMaxGradingMinutes'];
  const ok =
    REQUEST_REASONS.includes(r['reasonCode'] as never) &&
    (r['otherCampusJob'] === 'yes' || r['otherCampusJob'] === 'no') &&
    typeof max === 'number' &&
    Number.isSafeInteger(max) &&
    max >= 0 &&
    max <= 1200 &&
    r['confirmationTextVersion'] === WORKER_TEXT_VERSION;
  if (!ok) throw invalid();
  return {
    reasonCode: r['reasonCode'],
    otherCampusJob: r['otherCampusJob'],
    textVersion: r['confirmationTextVersion'],
    maxGradingMinutes: max,
  };
}

/** In a trial organization over-20 requests are off (L3-10): refused as not authorized. */
async function requireNotTrial(ctx: Ctx, rt: ApiRuntimes): Promise<void> {
  const org = await rt.booking.snapshot((r) => r.get<{ kind?: unknown }>(`orgs/${ctx.orgId}`));
  if (org?.kind === 'trial')
    throw new IdentityError('NOT_AUTHORIZED', 'Over-20 requests are off in this trial.');
}

/**
 * Callable `slots.claim` (deployed as `slots-claimAny`, C1): validate; save the not-enrolled yes in
 * its own transaction first, so it survives a lost race (R-API-002); then an `overCap` payload
 * goes to the request path and anything else to `claimAny`. Nothing else is accepted (R-API-003).
 */
// @rule R-API-003
export async function slotsClaim(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const eventPath =
    typeof (data as { eventPath?: unknown })?.eventPath === 'string'
      ? (data as { eventPath: string }).eventPath
      : '';
  try {
    return await claimOrRequest(rawToken, data, rt);
  } catch (error) {
    throw await withWeekStart(error, rt, eventPath);
  }
}

async function claimOrRequest(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const i = readInput(data, ['eventPath'], ['notEnrolledConfirmed', 'overCap']);
  const confirmed = i['notEnrolledConfirmed'];
  if (confirmed !== undefined && confirmed !== true) throw invalid();
  const overCap = i['overCap'] === undefined ? undefined : overCapInput(i['overCap']);
  const eventPath = text(i['eventPath']);
  const ctx = await session(rawToken, rt);
  if (overCap !== undefined) await requireNotTrial(ctx, rt);
  if (confirmed === true) await confirmEnrolment(ctx, eventPath, rt.booking);
  if (overCap === undefined) {
    const r = await claimAny(ctx, eventPath, rt.booking);
    return { slotPath: r.slotPath, state: 'assigned' as const, existing: r.existing };
  }
  const r = await requestOverCap(ctx, eventPath, overCap, rt.booking);
  return {
    slotPath: r.slotPath,
    state: 'requested' as const,
    existing: false,
    expiresAt: r.expiresAt,
  };
}

/** The caller's own open request on a slot, if any: its path, found only among their own. */
async function openRequestFor(ctx: Ctx, rt: ApiRuntimes, slotPath: string) {
  const found = (await ownRequests(ctx, rt)).find(
    (r) =>
      r.doc['slotPath'] === slotPath &&
      (r.doc['state'] === 'pending' || r.doc['state'] === 'awaiting_worker'),
  );
  return found === undefined ? undefined : `${found.unitPath}/overcapRequests/${found.id}`;
}

/** Callable `slots.drop`: a requester withdrawing goes to `withdrawOverCap`, anyone else to `releaseSlot`. */
export async function slotsDrop(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const slotPath = text(readInput(data, ['slotPath'])['slotPath']);
  const ctx = await session(rawToken, rt);
  const request = await openRequestFor(ctx, rt, slotPath);
  if (request !== undefined) {
    await withdrawOverCap(ctx, request, rt.booking);
    return { slotPath, late: false };
  }
  const r = await releaseSlot(ctx, slotPath, rt.booking);
  return { slotPath, late: r.late ?? false };
}

/**
 * Callable `slots.resolveMove`: after an admin move put the worker over the limit, release (the
 * request is withdrawn, never late) or keep (the worker's own confirmation of the same request).
 */
export async function slotsResolveMove(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const i = readInput(data, ['slotPath', 'choice'], ['overCap']);
  const slotPath = text(i['slotPath']);
  const keep = i['choice'] === 'keep';
  if (!keep && (i['choice'] !== 'release' || i['overCap'] !== undefined)) throw invalid();
  if (keep && i['overCap'] === undefined) throw invalid();
  const input = keep ? overCapInput(i['overCap']) : undefined;
  const ctx = await session(rawToken, rt);
  if (keep) await requireNotTrial(ctx, rt);
  const request = await openRequestFor(ctx, rt, slotPath);
  if (request === undefined)
    throw new BookingError('REQUEST_NOT_FOUND', 'There is nothing to decide for this shift.');
  if (input === undefined) {
    await withdrawOverCap(ctx, request, rt.booking);
    return { slotPath, state: 'released' as const };
  }
  await confirmOverCap(ctx, request, input, rt.booking);
  return { slotPath, state: 'requested' as const };
}

/**
 * The over-20 numbers the screen shows need the week's start and the department's name; Booking
 * gives the week key only. They are added here, from the organization's own zone and the unit.
 */
async function withWeekStart(error: unknown, rt: ApiRuntimes, eventPath: string): Promise<unknown> {
  const d = isBookingError(error) ? error.details : undefined;
  if (!isBookingError(error) || error.code !== 'NEEDS_HOUR_REASON' || d === undefined) return error;
  const [, orgId, , unitId] = eventPath.split('/');
  if (orgId === undefined || unitId === undefined) return error;
  const extra = await rt.booking.snapshot(async (r) => {
    const org = await orgPolicyOf(r, orgId);
    const week = fourWeeks(r.now().getTime(), org.timeZone, org.policy.workweekStartDay).find(
      (w) => w.weekKey === d['weekKey'],
    );
    const unit = await r.get<{ name?: unknown }>(`orgs/${orgId}/units/${unitId}`);
    return {
      weekStart: week?.weekStart ?? '',
      unitLabel: typeof unit?.name === 'string' ? unit.name : '',
    };
  });
  return new BookingError(error.code, error.message, error.reason, { ...d, ...extra });
}
