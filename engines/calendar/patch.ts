import { invalidInput } from './errors';
import {
  MAX_EXTRA_SLOTS,
  exactKeys,
  requireCount,
  requireFlag,
  requireInstant,
  requireKind,
  requireLocations,
  requireSpan,
} from './validate';
import type { EventDoc } from './types';

export const HOST_PATCH_KEYS = [
  'kind',
  'startsAt',
  'endsAt',
  'locationIds',
  'inPerson',
  'extraSlots',
];
/** A change to a locked event may move it or its rooms, never its staffing (Booking owns that). */
export const CHANGE_PATCH_KEYS = ['startsAt', 'endsAt', 'locationIds'];

export interface EventPatch {
  readonly kind?: string;
  readonly startsAt?: number;
  readonly endsAt?: number;
  readonly locationIds?: string[];
  readonly inPerson?: boolean;
  readonly extraSlots?: number;
}

/** Validates a patch: only the named keys, at least one, each value checked. */
export function parsePatch(raw: unknown, allowed: readonly string[]): EventPatch {
  const d = exactKeys(raw, allowed, 'change');
  if (Object.keys(d).length === 0) throw invalidInput('The change is empty.');
  const out: { -readonly [K in keyof EventPatch]: EventPatch[K] } = {};
  if (d['kind'] !== undefined) out.kind = requireKind(d['kind']);
  if (d['startsAt'] !== undefined) out.startsAt = requireInstant(d['startsAt'], 'start');
  if (d['endsAt'] !== undefined) out.endsAt = requireInstant(d['endsAt'], 'end');
  if (d['locationIds'] !== undefined) out.locationIds = requireLocations(d['locationIds']);
  if (d['inPerson'] !== undefined) out.inPerson = requireFlag(d['inPerson'], 'in-person flag');
  if (d['extraSlots'] !== undefined)
    out.extraSlots = requireCount(d['extraSlots'], 'extra slots', 0, MAX_EXTRA_SLOTS);
  return out;
}

/** The start and end an event would have after the patch; the span must stay valid. */
export function mergedTimes(e: EventDoc, p: EventPatch): { startsAt: number; endsAt: number } {
  const startsAt = p.startsAt ?? Date.parse(e.startsAt);
  const endsAt = p.endsAt ?? Date.parse(e.endsAt);
  requireSpan(startsAt, endsAt);
  return { startsAt, endsAt };
}
