import { invalidInput } from './errors';
import type { BusyBlock } from './types';

export const MAX_EVENT_DAYS = 14;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Safe non-negative whole number; anything else (NaN, undefined, negative, fraction) throws. */
export function count(name: string, v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) {
    throw invalidInput(`${name} must be a whole number of at least 0.`);
  }
  return v;
}

/** A finite, whole-millisecond instant. */
export function instant(name: string, v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) {
    throw invalidInput(`${name} must be a valid instant.`);
  }
  return v;
}

export function text(name: string, v: unknown): string {
  if (typeof v !== 'string' || v === '') throw invalidInput(`${name} must be a non-empty text.`);
  return v;
}

export function oneOf<T extends string>(name: string, v: unknown, allowed: readonly T[]): T {
  if (typeof v !== 'string' || !allowed.includes(v as T)) {
    throw invalidInput(`${name} is not a known value.`);
  }
  return v as T;
}

export function flag(name: string, v: unknown): boolean {
  if (typeof v !== 'boolean') throw invalidInput(`${name} must be true or false.`);
  return v;
}

export function list(name: string, v: unknown): readonly unknown[] {
  if (!Array.isArray(v)) throw invalidInput(`${name} must be a list.`);
  return v;
}

export function record(name: string, v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw invalidInput(`${name} must be an object.`);
  }
  return v as Record<string, unknown>;
}

/** An interval with start before end, spanning at most MAX_EVENT_DAYS. */
export function interval(
  name: string,
  start: unknown,
  end: unknown,
  capped = true,
): [number, number] {
  const s = instant(`${name} start`, start);
  const e = instant(`${name} end`, end);
  if (e <= s) throw invalidInput(`${name} must end after it starts.`);
  if (capped && e - s > MAX_EVENT_DAYS * 86_400_000) throw invalidInput(`${name} is too long.`);
  return [s, e];
}

function optionalDate(name: string, v: unknown): void {
  if (v !== undefined && (typeof v !== 'string' || !DATE_KEY.test(v))) {
    throw invalidInput(`${name} must be a date like 2027-03-10.`);
  }
}

function weeklyBlock(b: Record<string, unknown>): void {
  const day = count('isoWeekday', b['isoWeekday']);
  if (day < 1 || day > 7) throw invalidInput('isoWeekday must be 1 to 7.');
  const start = count('startMinute', b['startMinute']);
  const end = count('endMinute', b['endMinute']);
  if (end > 1440 || start >= end)
    throw invalidInput('A weekly block needs start before end, within one day.');
  optionalDate('firstDate', b['firstDate']);
  optionalDate('lastDate', b['lastDate']);
}

/** Validates the busy-block shape (decision T-17); throws INVALID_INPUT. */
// @rule R-CLM-030
export function busyBlock(raw: unknown): BusyBlock {
  const b = record('A busy block', raw);
  if (b['kind'] === 'once') interval('A busy block', b['startsAt'], b['endsAt'], false);
  else if (b['kind'] === 'weekly') weeklyBlock(b);
  else throw invalidInput('A busy block must be once or weekly.');
  return raw as BusyBlock;
}
