import { HoursError } from './errors';
/**
 * A finite instant in whole epoch milliseconds inside the valid Date range. NaN, fractions,
 * strings and instants no Date can hold are refused.
 */
export declare function requireInstantMs(value: unknown, what: string): number;
/** Credit minutes of one slot: a whole number from 1 up to a week. */
export declare function requireWorkMinutes(value: unknown): number;
/** Whole minutes of at least 0 (allocations and totals). */
export declare function requireMinutes(value: unknown, what: string): number;
/** The slot must sit in the person's organization (and in the named unit when one is given). */
export declare function requireSlotIn(orgId: string, slotPath: unknown, unitId?: unknown): string;
export declare const conflict: (message: string) => HoursError;
