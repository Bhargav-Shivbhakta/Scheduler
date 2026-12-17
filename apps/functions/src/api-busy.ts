import { MAX_BUSY_BLOCKS } from '@scheduler/engine-calendar';
import { BookingError } from '@scheduler/engine-booking';
import { rec } from './api-docs';
import { readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';

type WebBlock =
  | {
      readonly id: string;
      readonly kind: 'once';
      readonly startsAt: string;
      readonly endsAt: string;
    }
  | {
      readonly id: string;
      readonly kind: 'weekly';
      readonly weekday: number;
      readonly startMinute: number;
      readonly endMinute: number;
    };

function blockOf(id: string, data: unknown): WebBlock | undefined {
  const doc = rec(data, 'blocked time');
  if (doc['source'] !== 'self') return undefined;
  const p = rec(doc['pattern'], 'blocked time');
  const num = (k: string) => {
    const v = p[k];
    if (typeof v !== 'number' || !Number.isSafeInteger(v))
      throw new BookingError('RECORD_INVALID', 'The stored blocked time is not valid.');
    return v;
  };
  if (p['kind'] === 'once')
    return {
      id,
      kind: 'once',
      startsAt: new Date(num('startsAt')).toISOString(),
      endsAt: new Date(num('endsAt')).toISOString(),
    };
  if (p['kind'] !== 'weekly')
    throw new BookingError('RECORD_INVALID', 'The stored blocked time is not valid.');
  return {
    id,
    kind: 'weekly',
    weekday: num('isoWeekday'),
    startMinute: num('startMinute'),
    endMinute: num('endMinute'),
  };
}

/**
 * Callable `busy.list` (R-API-014): the caller's own blocks they added themselves, at most 200. The
 * weekday is ISO 1 (Monday) to 7 (Sunday) on the wire. Class times from the roster are not listed.
 */
// @rule R-API-014
export async function busyList(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  readInput(data, []);
  const ctx = await startRead(rawToken, rt);
  const rows = await rt.queries.firstDocs(
    `orgs/${ctx.orgId}/people/${ctx.pid}/busyBlocks`,
    MAX_BUSY_BLOCKS + 1,
  );
  if (rows.length > MAX_BUSY_BLOCKS)
    throw new BookingError('RECORD_INVALID', 'The stored blocked times are not valid.');
  const blocks = rows.flatMap((row) => blockOf(row.id, row.data) ?? []);
  return { blocks };
}
