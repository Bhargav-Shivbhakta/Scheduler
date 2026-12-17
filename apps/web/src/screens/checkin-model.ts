import type { MySlot } from '../api/types';
import { fmt, S } from '../copy';

export const CHECK_IN_OPENS_MS = 30 * 60_000;

/** Slots whose check-in window is open: 30 minutes before the start until the end. */
export function openForCheckIn(slots: readonly MySlot[], now: number): MySlot[] {
  return slots.filter(
    (s) =>
      s.state === 'assigned' &&
      now >= Date.parse(s.startsAt) - CHECK_IN_OPENS_MS &&
      now < Date.parse(s.endsAt),
  );
}

export function codeProblem(code: string): string | undefined {
  if (code.length === 0) return S.checkin.none;
  if (code.length < 6) return fmt(S.checkin.short, { n: code.length });
  return undefined;
}
