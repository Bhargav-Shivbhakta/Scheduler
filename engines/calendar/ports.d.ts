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
    list<T>(collectionPath: string): Promise<readonly {
        readonly id: string;
        readonly data: T;
    }[]>;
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
    /** How many slots the event had before this call (their IDs are s1..sK); surplus ones go. */
    readonly previousCount: number;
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
export type NewSlotState = 'closed' | 'open';
/**
 * Slot side of the event lifecycle. Calendar never writes slot documents itself; the Booking
 * engine (T2-006) implements this and `apps/functions` wires it in. Every method runs inside the
 * caller's transaction. Slot IDs are `s1..sN` (`slotIdsFor`).
 *
 * No method may read the event or the slots written in the same transaction (the platform
 * buffers writes, so such a read would not see them). Everything a method needs is passed in.
 */
export interface SlotPort {
    /**
     * After the call the event has exactly `n` slots (s1..sn), all in `state` (T-28). This includes
     * existing closed slots s1..sK, which become `open` on a move into the lock window; slots
     * beyond `n` are removed.
     */
    createSlots(tx: CalendarTx, eventPath: string, n: number, view: SlotTemplate, state: NewSlotState): Promise<void>;
    /** Opens the named committed closed slots; used only by the lock job. A missing slot fails. */
    openSlots(tx: CalendarTx, eventPath: string, slotIds: readonly string[]): Promise<void>;
    /** Rewrites the copied event fields on the named committed slots. A missing slot fails. */
    copyEventToSlots(tx: CalendarTx, eventPath: string, slotIds: readonly string[], view: EventCopy): Promise<void>;
}
/** Booking-record side of busy blocks and held slots (implemented by Booking, T2-006). */
export interface BookingPort {
    /** Replaces the worker's busy times in the booking record with these (all sources). */
    replaceOwnBusy(tx: CalendarTx, personPath: string, patterns: readonly BusyBlock[]): Promise<void>;
    /** Paths of slots the worker already holds that this block overlaps (buffers apply, T-18). */
    heldSlotsOverlapping(tx: CalendarTx, personPath: string, block: BusyBlock, timeZone: string): Promise<readonly string[]>;
}
/** What the lock job asks the store: events still waiting to lock whose lock time has passed. */
export interface EventQueryPort {
    dueForLock(nowIso: string, limit: number): Promise<readonly {
        readonly path: string;
    }[]>;
}
/** The parts of the dependencies that writing an audit entry and an event needs. */
export interface TrailDeps {
    readonly auditTx: AuditTx;
    readonly now: () => Date;
    readonly newId: () => string;
}
/** What `completeChange` needs: one transaction for documents, the audit write port, clock and IDs. */
export interface CompleteDeps extends TrailDeps {
    readonly tx: CalendarTx;
}
export interface CalendarDeps extends CompleteDeps {
    readonly slots: SlotPort;
    readonly bookings: BookingPort;
}
