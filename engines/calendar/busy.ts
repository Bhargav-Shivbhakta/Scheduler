import { IdentityError } from '../identity';
import type { Ctx } from '../identity';
import { validateBusyBlock } from '../rules';
import type { BusyBlock } from '../rules';
import { invalidInput, viaRules } from './errors';
import { loadTimeZone } from './load';
import { busyCollectionOf, personPathOf } from './paths';
import type { CalendarDeps } from './ports';
import { BUSY_CATEGORY, writeTrail } from './trail';
import type { BusyDoc } from './types';
import { exactKeys, requireId } from './validate';

export const MAX_BUSY_BLOCKS = 200;
const ONCE_KEYS = ['kind', 'startsAt', 'endsAt'];
const WEEKLY_KEYS = ['kind', 'isoWeekday', 'startMinute', 'endMinute', 'firstDate', 'lastDate'];

export interface BusyWarning {
  readonly slotPaths: readonly string[];
}
export interface BusyResult {
  readonly id: string;
  readonly path: string;
  /** Present when the block overlaps slots the worker already holds (R-CLM-023). */
  readonly warning: BusyWarning | null;
}

const notYours = () => new IdentityError('NOT_AUTHORIZED', 'This is not your calendar.');

/** The worker's own person path, and nothing else: another path or a non-worker is refused. */
function ownPersonPath(ctx: Ctx, raw: unknown): string {
  const own = personPathOf(ctx.orgId, ctx.pid);
  const isWorker = Object.values(ctx.units).some((roles) => roles.includes('worker'));
  if (raw !== own || !isWorker) throw notYours();
  return own;
}

async function allBlocks(deps: CalendarDeps, orgId: string, pid: string) {
  return deps.tx.list<BusyDoc>(busyCollectionOf(orgId, pid));
}

// @rule R-PRV-030
/** The validated pattern with only its known fields; an extra field is refused (fail closed). */
function cleanPattern(raw: unknown): BusyBlock {
  const block = viaRules(() => validateBusyBlock(raw));
  const keys = block.kind === 'once' ? ONCE_KEYS : WEEKLY_KEYS;
  if (Object.keys(block).some((k) => !keys.includes(k)))
    throw invalidInput('The blocked time has a field that is not accepted.');
  return { ...block };
}

const MAX_ONCE_MS = 14 * 86_400_000;

/** A one-off block is at most 14 days long and must end in the future. */
// @rule R-CLM-031
function checkOnce(block: BusyBlock, nowMs: number): void {
  if (block.kind !== 'once') return;
  if (block.endsAt - block.startsAt > MAX_ONCE_MS)
    throw invalidInput('A one-off blocked time can last at most 14 days.');
  if (block.endsAt <= nowMs) throw invalidInput('A blocked time must end in the future.');
}

/** Slot paths must be inside the caller's organization; anything else is a Booking fault. */
function checkedSlotPaths(orgId: string, paths: readonly string[]): string[] {
  const ok = Array.isArray(paths) && paths.every((p) => p.startsWith(`orgs/${orgId}/`));
  if (!ok) throw invalidInput('The held slots could not be checked.');
  return [...paths];
}

/**
 * A worker adds a blocked time to their own calendar. The block, the booking record's busy
 * list, the audit entry and the event are written in one transaction. A block that overlaps a
 * slot the worker already holds is still saved; the result lists those slots.
 */
// @rule R-CLM-023
// @rule R-EXM-029
// @rule R-PRV-029
export async function addBusyBlock(
  ctx: Ctx,
  rawInput: unknown,
  deps: CalendarDeps,
): Promise<BusyResult> {
  const input = exactKeys(rawInput, ['personPath', 'pattern'], 'request');
  const personPath = ownPersonPath(ctx, input['personPath']);
  const pattern = cleanPattern(input['pattern']);
  checkOnce(pattern, deps.now().getTime());
  const zone = await loadTimeZone(deps.tx, ctx.orgId, deps.now());
  const existing = await allBlocks(deps, ctx.orgId, ctx.pid);
  if (existing.length >= MAX_BUSY_BLOCKS) throw invalidInput('There are too many blocked times.');
  const id = requireId(deps.newId(), 'block ID');
  const path = `${busyCollectionOf(ctx.orgId, ctx.pid)}/${id}`;
  const at = deps.now().toISOString();
  const doc: BusyDoc = {
    source: 'self',
    pattern,
    createdAt: at,
    updatedAt: at,
    updatedBy: ctx.pid,
  };
  deps.tx.set(path, doc);
  const all: BusyBlock[] = [...existing.map((b) => b.data.pattern), pattern];
  await deps.bookings.replaceOwnBusy(deps.tx, personPath, all);
  const held = await deps.bookings.heldSlotsOverlapping(deps.tx, personPath, pattern, zone);
  const slotPaths = checkedSlotPaths(ctx.orgId, held);
  await writeTrail(deps, ctx.orgId, {
    actorId: ctx.pid,
    action: 'busy.added',
    target: path,
    category: BUSY_CATEGORY,
    after: { source: 'self', kind: pattern.kind },
    subjectIds: [ctx.pid],
    event: { type: 'busy.added', payload: { blockId: id } },
  });
  return { id, path, warning: slotPaths.length > 0 ? { slotPaths } : null };
}

/** A worker removes one of their own blocked times; blocks from the roster stay (source `roster`). */
// @rule R-PRV-029
export async function removeBusyBlock(
  ctx: Ctx,
  rawInput: unknown,
  deps: CalendarDeps,
): Promise<{ id: string }> {
  const input = exactKeys(rawInput, ['personPath', 'id'], 'request');
  const personPath = ownPersonPath(ctx, input['personPath']);
  const id = requireId(input['id'], 'block ID');
  const all = await allBlocks(deps, ctx.orgId, ctx.pid);
  const target = all.find((b) => b.id === id);
  if (target === undefined) throw invalidInput('This blocked time does not exist.');
  if (target.data.source !== 'self') throw notYours();
  const path = `${busyCollectionOf(ctx.orgId, ctx.pid)}/${id}`;
  deps.tx.delete(path);
  const rest = all.filter((b) => b.id !== id).map((b) => b.data.pattern);
  await deps.bookings.replaceOwnBusy(deps.tx, personPath, rest);
  await writeTrail(deps, ctx.orgId, {
    actorId: ctx.pid,
    action: 'busy.removed',
    target: path,
    category: BUSY_CATEGORY,
    before: { source: 'self', kind: target.data.pattern.kind },
    subjectIds: [ctx.pid],
    event: { type: 'busy.removed', payload: { blockId: id } },
  });
  return { id };
}
