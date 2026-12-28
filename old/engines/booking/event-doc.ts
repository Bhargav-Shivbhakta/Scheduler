import type { EventStatus } from '../rules';
import { recordInvalid } from './errors';
import { asRecord, isId, requireInstant } from './validate';

const STATUSES: readonly string[] = ['scheduled', 'locked', 'changing', 'cancelled', 'completed'];

/** The event fields Booking reads (the stored event has more). Times are epoch ms. */
export interface EventState {
  readonly status: EventStatus;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly hostIds: readonly string[];
  readonly version: number;
  readonly cancelling: boolean;
}

export function parseEvent(raw: unknown): EventState {
  const e = asRecord(raw);
  const ok =
    e !== undefined &&
    STATUSES.includes(e['status'] as string) &&
    Array.isArray(e['hostIds']) &&
    e['hostIds'].every((h) => isId(h)) &&
    Number.isSafeInteger(e['version']);
  if (!ok) throw recordInvalid('event');
  return {
    status: e['status'] as EventStatus,
    startsAt: requireInstant(e['startsAt'], 'event start'),
    endsAt: requireInstant(e['endsAt'], 'event end'),
    hostIds: e['hostIds'] as string[],
    version: e['version'] as number,
    cancelling: e['cancelling'] === true,
  };
}
