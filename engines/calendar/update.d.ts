import type { Ctx } from '../identity';
import type { CalendarDeps } from './ports';
import { type EventResult } from './types';
/**
 * A host moves or edits an event before its lock. Everything calculated is recomputed:
 * required slots, lock time, credit minutes and the short-notice flag; the slot count follows.
 * A move that brings the lock moment into the past locks the event in the same transaction.
 */
export declare function updateEvent(ctx: Ctx, eventPath: string, rawPatch: unknown, rawVersion: unknown, deps: CalendarDeps): Promise<EventResult>;
/**
 * A host cancels an event before its lock (or within the 15-minute correction window of a
 * short-notice event, through the change path). The reason is one of a fixed set of codes.
 */
export declare function cancelEvent(ctx: Ctx, eventPath: string, rawReason: unknown, rawVersion: unknown, deps: CalendarDeps): Promise<EventResult>;
