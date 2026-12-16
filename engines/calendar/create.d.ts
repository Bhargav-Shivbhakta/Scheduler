import type { Ctx } from '../identity';
import type { CalendarDeps } from './ports';
import type { EventResult } from './types';
/**
 * A host posts an event for one of their offerings (flow 2). Missing time and room are filled
 * from the offering's meeting pattern. When the lock moment has already passed, the same
 * transaction locks the event and opens its slots (short notice).
 */
export declare function createEvent(ctx: Ctx, rawInput: unknown, deps: CalendarDeps): Promise<EventResult>;
