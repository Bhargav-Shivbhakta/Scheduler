import { requireHostOf, requireRole } from '../identity';
import type { Ctx } from '../identity';
import type { UnitPolicy } from '../rules';
import { planEvent } from './derive';
import type { Plan } from './derive';
import { invalidInput } from './errors';
import { lockedCopy, recordLock, syncSlots } from './lifecycle';
import { loadOffering, loadTimeZone, loadUnitPolicy, requireRooms } from './load';
import { eventPathOf, parseEventPath, parseOfferingPath, unitPathOf } from './paths';
import { prefillFromOffering } from './prefill';
import type { CalendarDeps } from './ports';
import { writeTrail, EVENT_CATEGORY, snapshotOf } from './trail';
import type { EventDoc, EventResult, OfferingDoc } from './types';
import {
  MAX_EXTRA_SLOTS,
  exactKeys,
  iso,
  requireCount,
  requireFlag,
  requireId,
  requireInstant,
  requireKind,
  requireLocations,
  requireSpan,
} from './validate';

const KEYS = [
  'offeringPath',
  'kind',
  'startsAt',
  'endsAt',
  'locationIds',
  'inPerson',
  'extraSlots',
];

interface Times {
  readonly startsAt: number;
  readonly endsAt: number;
}

interface CreateInput {
  readonly offeringPath: string;
  readonly kind: string;
  readonly times: Times | null;
  readonly locationIds: string[] | null;
  readonly inPerson: boolean;
  readonly extra: number;
}

function parseCreate(raw: unknown): CreateInput {
  const d = exactKeys(raw, KEYS, 'request');
  if ((d['startsAt'] === undefined) !== (d['endsAt'] === undefined))
    throw invalidInput('Give both a start and an end, or neither.');
  const times =
    d['startsAt'] === undefined
      ? null
      : {
          startsAt: requireInstant(d['startsAt'], 'start'),
          endsAt: requireInstant(d['endsAt'], 'end'),
        };
  if (times !== null) requireSpan(times.startsAt, times.endsAt);
  parseOfferingPath(d['offeringPath']);
  return {
    offeringPath: d['offeringPath'] as string,
    kind: requireKind(d['kind']),
    times,
    locationIds: d['locationIds'] === undefined ? null : requireLocations(d['locationIds']),
    inPerson: requireFlag(d['inPerson'], 'in-person flag'),
    extra: requireCount(d['extraSlots'], 'extra slots', 0, MAX_EXTRA_SLOTS),
  };
}

/** Time and rooms: what the host gave, else the next class meeting of the offering. */
function resolveTimeAndRooms(
  input: CreateInput,
  offering: OfferingDoc,
  now: number,
  zone: string,
): { times: Times; locationIds: string[] } {
  const fill = input.times === null ? prefillFromOffering(offering, now, zone) : null;
  const times = fill
    ? { startsAt: Date.parse(fill.startsAt), endsAt: Date.parse(fill.endsAt) }
    : (input.times as Times);
  const given = input.locationIds ?? (offering.locationId === null ? [] : [offering.locationId]);
  if (given.length === 0) throw invalidInput('Choose a room.');
  return { times, locationIds: given };
}

function newDoc(
  input: CreateInput,
  p: { plan: Plan; times: Times; rooms: string[] },
  w: {
    offering: OfferingDoc;
    unitId: string;
    offeringId: string;
    now: Date;
    pid: string;
  },
): EventDoc {
  const at = w.now.toISOString();
  return {
    offeringId: w.offeringId,
    unitId: w.unitId,
    hostIds: [...w.offering.hostIds],
    kind: input.kind,
    startsAt: iso(p.times.startsAt),
    endsAt: iso(p.times.endsAt),
    locationIds: p.rooms,
    inPerson: input.inPerson,
    headcount: w.offering.enrollment,
    requestedExtraSlots: input.extra,
    requiredSlots: p.plan.requiredSlots,
    creditMinutes: p.plan.creditMinutes,
    shortNotice: p.plan.shortNotice,
    status: 'scheduled',
    lockAt: p.plan.lockAt,
    lockedAt: null,
    alertsSent: [],
    changingSince: null,
    cancelling: false,
    cancelReason: null,
    version: 1,
    createdAt: at,
    updatedAt: at,
    updatedBy: w.pid,
  };
}

/**
 * A host posts an event for one of their offerings (flow 2). Missing time and room are filled
 * from the offering's meeting pattern. When the lock moment has already passed, the same
 * transaction locks the event and opens its slots (short notice).
 */
// @rule R-EXM-001
// @rule R-EXM-007
// @rule R-EXM-009
export async function createEvent(
  ctx: Ctx,
  rawInput: unknown,
  deps: CalendarDeps,
): Promise<EventResult> {
  const input = parseCreate(rawInput);
  const off = parseOfferingPath(input.offeringPath);
  requireRole(ctx, unitPathOf(off.orgId, off.unitId), 'host');
  const offering = await loadOffering(deps.tx, input.offeringPath);
  requireHostOf(ctx, { path: input.offeringPath, hostIds: offering.hostIds });
  const now = deps.now();
  const zone = await loadTimeZone(deps.tx, off.orgId, now);
  const policy = await loadUnitPolicy(deps.tx, off.orgId, off.unitId);
  const { times, locationIds } = resolveTimeAndRooms(input, offering, now.getTime(), zone);
  await requireRooms(deps.tx, off.orgId, locationIds);
  const plan = planEvent(
    { headcount: offering.enrollment, roomCount: locationIds.length, extra: input.extra, ...times },
    policy,
    now.getTime(),
  );
  const path = eventPathOf(off.orgId, off.unitId, requireId(deps.newId(), 'event ID'));
  const base = newDoc(
    input,
    { plan, times, rooms: locationIds },
    {
      offering,
      unitId: off.unitId,
      offeringId: off.id,
      now,
      pid: ctx.pid,
    },
  );
  return store(ctx, deps, { path, base, policy, now, locksNow: plan.shortNotice });
}

async function store(
  ctx: Ctx,
  deps: CalendarDeps,
  w: { path: string; base: EventDoc; policy: UnitPolicy; locksNow: boolean; now: Date },
): Promise<EventResult> {
  const ref = parseEventPath(w.path);
  const event = w.locksNow ? lockedCopy(w.base, w.now, w.policy, false) : w.base;
  deps.tx.set(w.path, event);
  const state = w.locksNow ? 'open' : 'closed';
  await syncSlots(deps, w.path, { event, n: event.requiredSlots, previous: 0, state });
  await writeTrail(deps, ref.orgId, {
    actorId: ctx.pid,
    action: 'event.created',
    target: w.path,
    category: EVENT_CATEGORY,
    after: snapshotOf(w.base),
    event: { type: 'event.created', payload: { path: w.path, unitId: ref.unitId, version: 1 } },
  });
  if (w.locksNow) await recordLock(deps, w.path, w.base, event, ctx.pid);
  return { path: w.path, event };
}
