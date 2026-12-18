import { hostApi } from './client-host';
import { ApiError, toApiError } from './errors';
import { createLimiter } from './limiter';
import type { Transport } from './transport';
import type {
  BusyInput,
  CallableName,
  ContestReason,
  Input,
  Output,
  OverCapConfirm,
  PrefType,
} from './types';

export interface ClientDeps {
  readonly transport: Transport;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

/** Automatic retries on BUSY_RETRY: at most two, never faster than 1 second apart. */
export const BUSY_AUTO_RETRIES = 2;
export const BUSY_MIN_WAIT_MS = 1000;

type Call = <K extends CallableName>(name: K, input: Input<K>) => Promise<Output<K>>;

function makeCall(transport: Transport): Call {
  return async (name, input) => {
    try {
      return (await transport.call(name, input)) as Output<typeof name>;
    } catch (error) {
      throw toApiError(error);
    }
  };
}

/**
 * `slots.claim` is the callable for Booking's `claimAny` (decision T-47): the browser names the
 * exam by its full path and the server picks the slot. The browser never names a slot to claim.
 *
 * Claims with the server's own contract: every attempt, including an automatic retry after
 * BUSY_RETRY, counts against 10 attempts per 10 seconds, so the client can never beat the limit.
 */
function makeClaim(call: Call, deps: ClientDeps) {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = deps.random ?? Math.random;
  const limiter = createLimiter(now);
  const attemptOnce = (input: Input<'slots.claim'>) => {
    const wait = limiter.take();
    if (wait > 0) return Promise.reject(new ApiError('RATE_LIMITED', { retryAfterMs: wait }));
    return call('slots.claim', input);
  };
  return async (eventPath: string, options: ClaimOptions = {}, onRetry?: () => void) => {
    const { overCap, notEnrolledConfirmed } = options;
    const input: Input<'slots.claim'> = {
      eventPath,
      ...(overCap === undefined ? {} : { overCap }),
      ...(notEnrolledConfirmed === true ? { notEnrolledConfirmed } : {}),
    };
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await attemptOnce(input);
      } catch (error) {
        const busy = error instanceof ApiError && error.code === 'BUSY_RETRY';
        if (!busy || attempt >= BUSY_AUTO_RETRIES) throw error;
        onRetry?.();
        const wait = Math.max(error.details.retryAfterMs ?? 0, BUSY_MIN_WAIT_MS);
        await sleep(wait + Math.floor(random() * 250));
      }
    }
  };
}

export interface ClaimOptions {
  readonly overCap?: OverCapConfirm;
  /** The worker confirmed they are not enrolled in this exam's course this term (P-42). */
  readonly notEnrolledConfirmed?: true;
}

export function createClient(deps: ClientDeps) {
  const call = makeCall(deps.transport);
  return {
    listOpen: () => call('slots.listOpen', {}),
    listMine: () => call('slots.listMine', {}),
    claim: makeClaim(call, deps),
    resolveMove: (input: Input<'slots.resolveMove'>) => call('slots.resolveMove', input),
    contest: (checkinPath: string, reason: ContestReason) =>
      call('attendance.contest', { checkinPath, reason }),
    drop: (slotPath: string) => call('slots.drop', { slotPath }),
    hold: (slotPath: string) => call('slots.hold', { slotPath }),
    registerDevice: (token: string) => call('devices.register', { token }),
    busyList: () => call('busy.list', {}),
    busyAdd: (input: BusyInput) => call('busy.add', input),
    busyRemove: (id: string) => call('busy.remove', { id }),
    checkIn: (eventPath: string, code: string) => call('attendance.checkIn', { eventPath, code }),
    hours: (weekKey?: string) => call('hours.mine', weekKey === undefined ? {} : { weekKey }),
    prefs: () => call('prefs.get', {}),
    updatePrefs: (muted: readonly PrefType[]) => call('prefs.update', { muted }),
    rotateCalendar: () => call('calendar.rotateToken', {}),
    revokeCalendar: () => call('calendar.revoke', {}),
    unregisterDevice: (token: string) => call('devices.unregister', { token }),
    changeNotice: (eventPath: string) => call('notices.change', { eventPath }),
    myRecords: () => call('reports.myRecords', {}),
    ...hostApi(call),
    trialAcknowledge: (textVersion: string) => call('trial.acknowledge', { textVersion }),
    trialList: () => call('trialAdmin.list', {}),
    trialAdd: (input: Input<'trialAdmin.add'>) => call('trialAdmin.add', input),
    trialRemove: (email: string) => call('trialAdmin.remove', { email, erase: true }),
    trialGateDate: (input: Input<'trialAdmin.setGateDate'>) =>
      call('trialAdmin.setGateDate', input),
    confirmEnrolment: (offeringPath: string, termId: string) =>
      call('enrolment.confirm', { offeringPath, termId }),
    enrolmentStatus: (offeringPath: string, termId: string) =>
      call('enrolment.status', { offeringPath, termId }),
  };
}

export type Api = ReturnType<typeof createClient>;
