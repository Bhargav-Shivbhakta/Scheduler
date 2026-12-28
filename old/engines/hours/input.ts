import { HoursError, invalidInput } from './errors';
import { parseSlotPath, requireId } from './paths';
import { MAX_ENTRY_MINUTES } from './types';

/** The largest instant a JavaScript Date holds (epoch ms). */
const MAX_INSTANT_MS = 8.64e15;

/**
 * A finite instant in whole epoch milliseconds inside the valid Date range. NaN, fractions,
 * strings and instants no Date can hold are refused.
 */
export function requireInstantMs(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || Math.abs(value) > MAX_INSTANT_MS)
    throw invalidInput(`The ${what} must be a valid instant.`);
  return value;
}

/** Credit minutes of one slot: a whole number from 1 up to a week. */
export function requireWorkMinutes(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_ENTRY_MINUTES
  )
    throw invalidInput('The minutes must be a whole number from 1 to 10080.');
  return value;
}

/** Whole minutes of at least 0 (allocations and totals). */
export function requireMinutes(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw invalidInput(`The ${what} must be a whole number of at least 0.`);
  return value;
}

/** The slot must sit in the person's organization (and in the named unit when one is given). */
export function requireSlotIn(orgId: string, slotPath: unknown, unitId?: unknown): string {
  const ref = parseSlotPath(slotPath);
  if (ref.orgId !== orgId) throw invalidInput('The slot is not in the same organization.');
  if (unitId !== undefined && requireId(unitId, 'unit') !== ref.unitId)
    throw invalidInput('The slot is not in the named unit.');
  return slotPath as string;
}

export const conflict = (message: string): HoursError => new HoursError('LEDGER_CONFLICT', message);
