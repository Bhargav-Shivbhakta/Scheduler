import type { BusyInput, CallableName, ErrorCode, Input, Output, OverCapNumbers } from '../types';
import type { ErrorDetails } from '../errors';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The body the server expects, where the screen's shape differs from the function's (R-UX-054). */
export function toWire(name: CallableName, input: unknown): unknown {
  if (name === 'attendance.requestSubstitute')
    return walkInBody(input as Input<'attendance.requestSubstitute'>);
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
  const extra = isRecord(d['details']) ? d['details'] : {};
  const overCap = overCapOf(extra);
  const details: ErrorDetails = {
    ...(typeof d['reason'] === 'string' ? { reason: d['reason'] } : {}),
    ...(num(extra['retryAfterMs']) ? { retryAfterMs: extra['retryAfterMs'] } : {}),
    ...(typeof extra['at'] === 'string' ? { at: extra['at'] } : {}),
    ...(num(extra['limitMinutes']) ? { limitMinutes: extra['limitMinutes'] } : {}),
    ...(overCap === undefined ? {} : { overCap }),
  };
  return { code: d['appCode'] ?? e['message'], details };
}

export type { ErrorCode };

/** The walk-in body has exactly four keys: no ID type, number or note can ride along (P-59). */
function walkInBody(
  v: Input<'attendance.requestSubstitute'>,
): Input<'attendance.requestSubstitute'> {
  return {
    eventPath: v.eventPath,
    absentPersonId: v.absentPersonId,
    walkInPersonId: v.walkInPersonId,
    attested: true,
  };
}
