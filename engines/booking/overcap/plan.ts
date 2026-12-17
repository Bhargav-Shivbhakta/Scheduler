import { previewApproval } from '../../hours';
import type { ApprovalPreview, ApprovalRefusal } from '../../hours';
import type { Ctx } from '../../identity';
import { BookingError } from '../errors';
import type { BookingErrorCode } from '../errors';
import type { Env, PersonState } from '../load';
import { personPathOf, requesterPathOf } from '../paths';
import type { TxScope } from '../ports';
import { countedPending } from './booking-doc';
import {
  NOT_APPROVABLE_TEXT,
  TOO_LATE_TEXT,
  WORKER_CONFIRMATION_TEXT,
  WORKER_TEXT_VERSION,
} from './text';
import { windowFor } from './timing';

type Approvable = Extract<ApprovalPreview, { ok: true }>;

/** What the worker is shown, and the one number they confirm. */
export interface Numbers {
  readonly weekKey: string;
  /** This unit's grading maximum for the week if the request were approved now. */
  readonly maxGradingMinutes: number;
  readonly shown: Readonly<Record<string, number | string>>;
}

export interface Plan extends Numbers {
  readonly expiresAt: number;
  readonly reminderAt: number;
}

/** What each Hours refusal means to the worker (HOUR_CAP_HARD is never overridable). */
const REFUSAL: Readonly<Record<ApprovalRefusal, readonly [BookingErrorCode, string]>> = {
  HOUR_CAP_HARD: ['HOUR_CAP_HARD', 'These hours are over the limit that no approval can lift.'],
  ALLOCATION_TOO_LOW: ['OVER_CAP_NOT_APPROVABLE', NOT_APPROVABLE_TEXT],
  REQUEST_EXPIRED: ['REQUEST_EXPIRED', 'This request has expired.'],
};

/** A worker acting for themselves: the shape Hours' read-only preview asks for. */
export const workerCtx = (orgId: string, pid: string, unitId: string): Ctx => ({
  orgId,
  pid,
  oa: false,
  units: { [unitId]: ['worker'] },
});

/** The preview of this slot's approval at `expiresAt` (read only). */
export function previewFor(scope: TxScope, env: Env, p: { pid: string }, expiresAt: number) {
  const ctx = workerCtx(env.ref.orgId, p.pid, env.ref.unitId);
  const input = {
    slotPath: env.slotPath,
    startsAt: Date.parse(env.slot.startsAt),
    minutes: env.slot.creditMinutes,
    requestExpiresAt: expiresAt,
  };
  const person = personPathOf(env.ref.orgId, p.pid);
  return previewApproval(scope.tx, ctx, person, env.unitPath, input, scope);
}

/** Throws the refusal an Hours preview gave, in the worker's words (R-HRS-057, Legal row 7). */
export function requireApprovable(r: ApprovalPreview): Approvable {
  if (r.ok) return r;
  const [code, message] = REFUSAL[r.reason];
  throw new BookingError(code, message);
}

/** One request per worker per event: once made, no new one for that event after it was withdrawn, declined or expired (a system void frees it, R-HRS-063). */
// @rule R-HRS-063
export async function requireFirstRequest(scope: TxScope, env: Env, pid: string): Promise<void> {
  if ((await scope.tx.get<unknown>(requesterPathOf(env.eventPath, pid))) !== undefined)
    throw new BookingError(
      'REQUEST_ALREADY_MADE',
      'You have already made a request for this event.',
    );
}

/** Requests exist only where the university switched them on; otherwise HOUR_CAP_SOFT (R-HRS-055). */
// @rule R-HRS-055, R-HRS-064
export function requireEnabled(env: Env): void {
  if (!env.overCapEnabled)
    throw new BookingError(
      'HOUR_CAP_SOFT',
      'Ask your supervisor to lower your grading hours first.',
    );
}

/** The worker's own numbers for the week, from an approvable preview (R-HRS-056). */
export function numbersFor(env: Env, view: Approvable): Numbers {
  const slotMinutes = env.slot.creditMinutes;
  const shown = {
    allocatedMinutes: view.allocatedTotalMinutes,
    workMinutes: view.workMinutes,
    slotMinutes,
    totalMinutes: view.allocatedTotalMinutes + view.workMinutes + slotMinutes,
    softLimitMinutes: view.softLimitMinutes,
    maxGradingMinutes: view.newAllocatedMinutes,
    weekKey: view.weekKey,
    textVersion: WORKER_TEXT_VERSION,
    text: WORKER_CONFIRMATION_TEXT,
  };
  return { weekKey: view.weekKey, maxGradingMinutes: view.newAllocatedMinutes, shown };
}

/**
 * Everything a new request needs before anything is held (R-HRS-054, R-HRS-055, R-HRS-057): the
 * university switch, enough time before the event, no other open request that week, and an
 * approval that could succeed. Each failure is a typed refusal and nothing is written.
 */
export async function planRequest(
  scope: TxScope,
  env: Env,
  p: PersonState,
  now: number,
): Promise<Plan> {
  requireEnabled(env);
  const window = windowFor(now, env.event.startsAt);
  if (window === null) throw new BookingError('OVER_CAP_TOO_LATE', TOO_LATE_TEXT);
  if (countedPending(p.booking, now).some((r) => r.weekKey === p.weekKey))
    throw new BookingError('REQUEST_ALREADY_PENDING', 'You already have a request open this week.');
  await requireFirstRequest(scope, env, p.pid);
  const view = requireApprovable(await previewFor(scope, env, p, window.expiresAt));
  const expiresAt = new Date(window.expiresAt).toISOString();
  const numbers = numbersFor(env, view);
  return { ...window, ...numbers, shown: { ...numbers.shown, expiresAt } };
}

/** The first answer of the two-step flow: the worker's own numbers, nothing held (R-HRS-056). */
export function needsReason(n: Numbers): BookingError {
  return new BookingError(
    'NEEDS_HOUR_REASON',
    'Confirm the hours below to ask your coordinator for approval.',
    undefined,
    n.shown,
  );
}
