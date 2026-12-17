import { invalidInput } from '../errors';
import { asRecord } from '../validate';
import { DECLINE_REASONS, WORKER_REASONS } from './types';
import type { DeclineReason, RequestReason } from './types';

export interface RequestInput {
  readonly reasonCode: RequestReason;
  /** Asked of everyone; only the yes or no is kept, never why or where. */
  readonly otherCampusJob: 'yes' | 'no';
  /** The worker's confirmation (step two); absent on the first call. */
  readonly textVersion?: string;
  readonly maxGradingMinutes?: number;
}

/** Copies the input once, then checks every field (a getter cannot change what is stored). */
export function parseRequestInput(raw: unknown): RequestInput {
  const r = asRecord(raw) === undefined ? undefined : { ...(raw as Record<string, unknown>) };
  const max = r?.['maxGradingMinutes'];
  const ok =
    r !== undefined &&
    WORKER_REASONS.includes(r['reasonCode'] as RequestReason) &&
    ['yes', 'no'].includes(r['otherCampusJob'] as string) &&
    (r['textVersion'] === undefined || typeof r['textVersion'] === 'string') &&
    (max === undefined || (typeof max === 'number' && Number.isSafeInteger(max) && max >= 0));
  if (!ok) throw invalidInput('The request is not valid.');
  return {
    reasonCode: r['reasonCode'] as RequestReason,
    otherCampusJob: r['otherCampusJob'] as 'yes' | 'no',
    ...(r['textVersion'] === undefined ? {} : { textVersion: r['textVersion'] as string }),
    ...(max === undefined ? {} : { maxGradingMinutes: max }),
  };
}

export type Decision =
  | { readonly kind: 'approve'; readonly coordinatorConfirmed: true; readonly textVersion: string }
  | { readonly kind: 'decline'; readonly reason: DeclineReason };

/** The coordinator's answer: approving needs the ticked confirmation; declining a fixed code. */
export function parseDecision(raw: unknown): Decision {
  const r = asRecord(raw) === undefined ? undefined : { ...(raw as Record<string, unknown>) };
  if (r?.['kind'] === 'approve' && r['coordinatorConfirmed'] === true) {
    if (typeof r['textVersion'] === 'string')
      return { kind: 'approve', coordinatorConfirmed: true, textVersion: r['textVersion'] };
  }
  if (r?.['kind'] === 'decline' && DECLINE_REASONS.includes(r['reason'] as DeclineReason))
    return { kind: 'decline', reason: r['reason'] as DeclineReason };
  throw invalidInput('The decision is not valid.');
}
