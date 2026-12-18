import type { BusyInput, CallableName, ErrorCode, Input, Output, OverCapNumbers } from '../types';
import type { ErrorDetails } from '../errors';
import { adminFromWire } from './map-admin';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The body the server expects, where the screen's shape differs from the function's (R-UX-054). */
export function toWire(name: CallableName, input: unknown): unknown {
  if (name !== 'busy.add') return input;
  const b = input as BusyInput;
  if (b.kind === 'once')
    return {
      pattern: { kind: 'once', startsAt: Date.parse(b.startsAt), endsAt: Date.parse(b.endsAt) },
    };
  return {
    pattern: {
      kind: 'weekly',
      isoWeekday: b.weekday,
      startMinute: b.startMinute,
      endMinute: b.endMinute,
    },
  };
}

/** The answer the screen reads, built from what the function returned. */
export function fromWire(name: CallableName, input: unknown, result: unknown): unknown {
  if (name.startsWith('overcap.')) return adminFromWire(name, input, result);
  const r = isRecord(result) ? result : {};
  switch (name) {
    case 'busy.add':
      return {
        block: { ...(input as BusyInput), id: r['id'] },
        overlapsHeldSlot: r['warning'] !== null && r['warning'] !== undefined,
      } satisfies Output<'busy.add'> | Record<string, unknown>;
    case 'busy.remove':
      return { id: (input as Input<'busy.remove'>).id };
    case 'devices.register':
      return { registered: true };
    case 'devices.unregister':
      return { unregistered: true };
    case 'slots.hold':
      return { holdUntil: r['holdUntil'] };
    default:
      return result;
  }
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Booking's numbers for an over-20 question, in the shape the screen shows (OverCapNumbers). */
function overCapOf(d: Record<string, unknown>): OverCapNumbers | undefined {
  const ok =
    num(d['allocatedMinutes']) &&
    num(d['workMinutes']) &&
    num(d['softLimitMinutes']) &&
    num(d['slotMinutes']) &&
    num(d['maxGradingMinutes']) &&
    typeof d['expiresAt'] === 'string';
  if (!ok) return undefined;
  return {
    weekStart: typeof d['weekStart'] === 'string' ? d['weekStart'] : '',
    allocatedMinutes: d['allocatedMinutes'] as number,
    proctoringMinutes: d['workMinutes'] as number,
    limitMinutes: d['softLimitMinutes'] as number,
    thisShiftMinutes: d['slotMinutes'] as number,
    newGradingMaxMinutes: d['maxGradingMinutes'] as number,
    unitLabel: typeof d['unitLabel'] === 'string' ? d['unitLabel'] : '',
    expiresAt: d['expiresAt'] as string,
  };
}

/** Only fields the screens know are kept; nothing else of the server's answer is shown. */
export function detailsOf(error: unknown): { code: unknown; details: ErrorDetails } {
  const e = isRecord(error) ? error : {};
  const d = isRecord(e['details']) ? e['details'] : {};
  // Booking and import nest the details; the access callables put them beside `appCode`.
  const extra = isRecord(d['details']) ? d['details'] : d;
  const overCap = overCapOf(extra);
  const details: ErrorDetails = {
    ...(typeof d['reason'] === 'string' ? { reason: d['reason'] } : {}),
    ...(num(extra['retryAfterMs']) ? { retryAfterMs: extra['retryAfterMs'] } : {}),
    ...(num(extra['limitMinutes']) ? { limitMinutes: extra['limitMinutes'] } : {}),
    ...(overCap === undefined ? {} : { overCap }),
    ...(typeof extra['startedAt'] === 'string' ? { startedAt: extra['startedAt'] } : {}),
    ...(typeof extra['latest'] === 'string' ? { latest: extra['latest'] } : {}),
    ...(Array.isArray(extra['missing']) && extra['missing'].every((m) => typeof m === 'string')
      ? { missing: extra['missing'] as string[] }
      : {}),
    ...(typeof extra['startsAt'] === 'string' ? { currentStart: extra['startsAt'] } : {}),
    ...(typeof extra['endsAt'] === 'string' ? { currentEnd: extra['endsAt'] } : {}),
  };
  return { code: d['appCode'] ?? e['message'], details };
}

export type { ErrorCode };
