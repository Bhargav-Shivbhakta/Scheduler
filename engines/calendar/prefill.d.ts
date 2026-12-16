import type { OfferingDoc } from './types';
export interface Prefill {
    readonly startsAt: string;
    readonly endsAt: string;
    readonly locationIds: readonly string[];
}
/**
 * The next class meeting after `nowMs`, as an event time and room: date, time, length and room
 * come from the offering and the host may change every one of them. An offering with no fixed
 * meeting time (or none in the next two weeks) cannot be pre-filled and throws INVALID_INPUT.
 */
export declare function prefillFromOffering(offering: Pick<OfferingDoc, 'pattern' | 'locationId'>, nowMs: number, timeZone: string): Prefill;
