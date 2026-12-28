import type { Ctx } from '../identity';
import { parseBooking, parseSlot } from './docs';
import { invalidInput } from './errors';
import { checkCtx } from './guard';
import { bookingCollectionOf, parseSlotPath, parseUnitPath } from './paths';
import type { BookingTx } from './ports';
import type { SlotState } from './types';

export const OWN_BOOKING_PAGE = 50;

type Reader = Pick<BookingTx, 'get' | 'listPage'>;

/** What a read-only view of a slot shows: when it runs, how many minutes it credits, its state. */
export interface SlotShift {
  readonly slotPath: string;
  readonly eventId: string;
  readonly state: SlotState;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly creditMinutes: number;
}

/**
 * A slot's public view (times, credit, state), validated. Read-only and not audited: the slot
 * document holds no person. The caller audits whatever it reads about people (T-60).
 */
export async function readSlotShift(
  tx: Pick<BookingTx, 'get'>,
  slotPath: string,
): Promise<SlotShift> {
  const ref = parseSlotPath(slotPath);
  const s = parseSlot(await tx.get<unknown>(slotPath));
  return {
    slotPath,
    eventId: ref.eventId,
    state: s.state,
    startsAt: Date.parse(s.startsAt),
    endsAt: Date.parse(s.endsAt),
    creditMinutes: s.creditMinutes,
  };
}

/** One of the caller's own booked slots. */
export interface OwnShift {
  readonly slotPath: string;
  readonly eventId: string;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly minutes: number;
}

/**
 * The caller's OWN booked slots in one unit that start in `[fromMs, toMs)`, from their own
 * booking records. The person is always the caller; there is no way to name another. Read-only:
 * the caller records the disclosure (a `self` read, T-60).
 */
export async function readOwnShifts(
  rawCtx: unknown,
  tx: Reader,
  unitPath: string,
  range: { readonly fromMs: number; readonly toMs: number },
): Promise<readonly OwnShift[]> {
  const ctx: Ctx = checkCtx(rawCtx);
  parseUnitPath(unitPath);
  if (!Number.isSafeInteger(range.fromMs) || !Number.isSafeInteger(range.toMs))
    throw invalidInput('The range is not valid.');
  const terms = await tx.listPage<unknown>(bookingCollectionOf(ctx.orgId, ctx.pid), {
    limit: OWN_BOOKING_PAGE,
  });
  return terms
    .flatMap((t) => parseBooking(t.data).assignments)
    .filter((a) => a.startsAt >= range.fromMs && a.startsAt < range.toMs)
    .filter((a) => a.slotPath.startsWith(`${unitPath}/`))
    .map((a) => ({
      slotPath: a.slotPath,
      eventId: a.eventId,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      minutes: a.minutes,
    }));
}
