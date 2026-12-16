import type { BusyBlock } from '../rules';
import type { AuditTx } from '../audit';

/**
 * Transaction-scoped document access. Reads go to the store at once; writes are buffered and
 * applied after every read. The Firestore adapter implements it in `platform/firebase`.
 */
export interface CalendarTx {
  get<T>(path: string): Promise<T | undefined>;
  set(path: string, data: object): void;
  delete(path: string): void;
  /** Every document directly inside a collection, with its ID. */
  list<T>(collectionPath: string): Promise<readonly { readonly id: string; readonly data: T }[]>;
}

/** What a slot needs to know about its event when it is created. Times are UTC ISO strings. */
export interface SlotTemplate {
  readonly unitId: string;
  readonly eventId: string;
  readonly offeringId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
  readonly creditMinutes: number;
}

/** The event fields copied onto each slot, kept equal to the event (design pack, conventions). */
export interface EventCopy {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly hostIds: readonly string[];
  readonly locationIds: readonly string[];
  readonly creditMinutes: number;
  readonly version: number;
}

/**
 * Slot side of the event lifecycle. Calendar never writes slot documents itself; the Booking
 * engine (T2-006) implements this and `apps/functions` wires it in. Every method runs inside
 * the caller's transaction.
 */
export interface SlotPort {
  /** Makes the event's closed slots exactly `n` (creates or removes closed ones; none are held yet). */
  createClosedSlots(
    tx: CalendarTx,
    eventPath: string,
    n: number,
    view: SlotTemplate,
  ): Promise<void>;
  /** Opens every closed slot of the event. */
  openSlots(tx: CalendarTx, eventPath: string): Promise<void>;
  /** Rewrites the copied event fields on every slot of the event. */
  copyEventToSlots(tx: CalendarTx, eventPath: string, view: EventCopy): Promise<void>;
}

/** Booking-record side of busy blocks and held slots (implemented by Booking, T2-006). */
export interface BookingPort {
  /** Replaces the worker's busy times in the booking record with these (all sources). */
  replaceOwnBusy(tx: CalendarTx, personPath: string, patterns: readonly BusyBlock[]): Promise<void>;
  /** Paths of slots the worker already holds that this block overlaps (buffers apply, T-18). */
  heldSlotsOverlapping(
    tx: CalendarTx,
    personPath: string,
    block: BusyBlock,
    timeZone: string,
  ): Promise<readonly string[]>;
}

/** What the lock job asks the store: events still waiting to lock whose lock time has passed. */
export interface EventQueryPort {
  dueForLock(nowIso: string, limit: number): Promise<readonly { readonly path: string }[]>;
}

/** The parts of the dependencies that writing an audit entry and an event needs. */
export interface TrailDeps {
  readonly auditTx: AuditTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface CalendarDeps extends TrailDeps {
  readonly tx: CalendarTx;
  readonly slots: SlotPort;
  readonly bookings: BookingPort;
}
