import { recordRead } from '../audit';
import type { AuditTx, Disclosure } from '../audit';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { parseAssignment } from './docs';
import { recordInvalid } from './errors';
import { checkCtx } from './guard';
import { assignmentPathOf, parseEventPath, parseUnitPath, slotsOf, unitPathOf } from './paths';
import type { BookingTx } from './ports';
import { BOOKING_CATEGORY } from './types';
import type { DropDoc } from './types';
import { asRecord, isId } from './validate';

export interface ReadDeps {
  readonly tx: BookingTx;
  readonly auditTx: AuditTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface AssignmentRow {
  readonly slotPath: string;
  readonly assigneeId: string | null;
  readonly hostIds: readonly string[];
  readonly claimedAt: string | null;
  readonly holdBy: string | null;
}

export interface DropRow extends DropDoc {
  readonly id: string;
}

/** The disclosure of an unit admin reading these people's booking records. */
function disclosureFor(ctx: Ctx, people: Iterable<string>): Disclosure {
  return {
    subjectIds: [...new Set(people)],
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: [BOOKING_CATEGORY],
  };
}

/** Nothing read means nothing to disclose, so an empty result logs nothing (as Hours does). */
async function logRead(deps: ReadDeps, ctx: Ctx, target: string, people: string[]) {
  if (people.length === 0) return;
  await recordRead(deps.auditTx, ctx, target, disclosureFor(ctx, people), deps);
}

/**
 * A unit admin reads who holds, hosts or has held each slot of one event. The only way an admin
 * sees assignments (R-SEC-053): the rules deny the direct read, and every call that returns
 * people is logged as a `school_official` disclosure naming each of them.
 */
// @rule R-SEC-053
export async function readEventAssignments(
  rawCtx: unknown,
  eventPath: string,
  deps: ReadDeps,
): Promise<readonly AssignmentRow[]> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  const slots = await deps.tx.list<unknown>(slotsOf(eventPath));
  const rows: AssignmentRow[] = [];
  for (const s of slots) {
    const slotPath = `${slotsOf(eventPath)}/${s.id}`;
    const a = parseAssignment(await deps.tx.get<unknown>(assignmentPathOf(slotPath)));
    const { assigneeId, hostIds, claimedAt, holdBy } = a;
    rows.push({ slotPath, assigneeId, hostIds, claimedAt, holdBy });
  }
  const people = rows.flatMap((r) => [r.assigneeId, r.holdBy, ...r.hostIds]);
  await logRead(
    deps,
    ctx,
    eventPath,
    people.filter((p): p is string => p !== null),
  );
  return rows;
}

function parseDrop(id: string, raw: unknown): DropRow {
  const d = asRecord(raw);
  const ok =
    d !== undefined &&
    [d['eventId'], d['slotId'], d['personId'], d['unitId']].every(isId) &&
    typeof d['at'] === 'string' &&
    typeof d['late'] === 'boolean';
  if (!ok) throw recordInvalid('drop');
  return { id, ...(d as unknown as DropDoc) };
}

/** A unit admin reads the unit's drop history, logged like every other admin read (R-SEC-053). */
// @rule R-SEC-053
export async function readUnitDrops(
  rawCtx: unknown,
  unitPath: string,
  deps: ReadDeps,
): Promise<readonly DropRow[]> {
  const ctx = checkCtx(rawCtx);
  const ref = parseUnitPath(unitPath);
  requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  const listed = await deps.tx.list<unknown>(`${unitPath}/drops`);
  const rows = listed.map((d) => parseDrop(d.id, d.data));
  await logRead(
    deps,
    ctx,
    unitPath,
    rows.map((r) => r.personId),
  );
  return rows;
}
