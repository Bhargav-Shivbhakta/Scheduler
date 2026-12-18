import { ApiError } from '../errors';
import { CANCEL_REASONS, EXAM_KINDS, type HostSlotRow, type Input, type Output } from '../types';
import { audit, eventView, ownEvent, requireHost, stateOf } from './host-core';
import { UNITS } from './state';
import { DAY_MS, HOST_PREFIX, type HostRec, type HostState } from './host-state';

export function listHosted(
  h: HostState,
  input: Input<'events.listHosted'>,
  now: number,
): Output<'events.listHosted'> {
  requireHost(h);
  const from = Date.parse(input.from);
  const to = Date.parse(input.to);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) throw new ApiError('INVALID_INPUT');
  const events = h.events
    .filter((e) => e.endsAt >= from && e.startsAt <= to)
    .sort((a, b) => a.startsAt - b.startsAt)
    .map((e) => eventView(h, e, now));
  return { events };
}

export function offerings(h: HostState): Output<'offerings.listHosted'> {
  requireHost(h);
  return { offerings: h.offerings, units: UNITS.slice(0, 1) };
}

export function locations(h: HostState, input: Input<'locations.list'>): Output<'locations.list'> {
  requireHost(h);
  if (typeof input.unitPath !== 'string' || input.unitPath === '')
    throw new ApiError('INVALID_INPUT');
  return { locations: h.locations };
}

/** One row per open, assigned or checked-in slot; no names (T-56). */
export function hostSlots(
  h: HostState,
  input: Input<'slots.hostSlots'>,
): Output<'slots.hostSlots'> {
  const r = ownEvent(h, input.eventPath);
  const row = (n: number, state: HostSlotRow['state']): HostSlotRow => ({
    slotPath: `${r.eventPath}/slots/s${n}`,
    state,
  });
  const rows = r.assignees.map((a, n) =>
    row(n, a.status === 'checked_in' ? 'checked_in' : 'assigned'),
  );
  const open = Math.max(0, r.needed + r.extraIsas - r.assignees.length);
  for (let k = 0; k < open; k++) rows.push(row(r.assignees.length + k, 'open'));
  return rows;
}

interface Fields {
  readonly kind?: unknown;
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly locationIds?: readonly string[];
  readonly extraSlots?: unknown;
}

function checked(h: HostState, r: Fields): void {
  const kindOk = r.kind === undefined || (EXAM_KINDS as readonly unknown[]).includes(r.kind);
  const timesOk = r.startsAt === undefined || Date.parse(r.startsAt) < Date.parse(r.endsAt ?? '');
  const place = (r.locationIds ?? []).every((id) => h.locations.some((l) => l.id === id));
  const extra = r.extraSlots;
  const extraOk =
    extra === undefined ||
    (Number.isInteger(extra) && (extra as number) >= 0 && (extra as number) <= 10);
  if (!kindOk || !timesOk || !place || !extraOk) throw new ApiError('INVALID_INPUT');
}

const written = (r: HostRec): Output<'events.create'> => ({
  path: r.eventPath,
  event: { version: r.version, status: r.cancelled ? 'cancelled' : 'scheduled' },
});

export function create(
  h: HostState,
  input: Input<'events.create'>,
  now: number,
): Output<'events.create'> {
  requireHost(h);
  const off = h.offerings.find((o) => o.offeringPath === input.offeringPath);
  if (off === undefined) throw new ApiError('NOT_AUTHORIZED');
  if (input.kind === undefined || input.extraSlots === undefined || input.startsAt === undefined)
    throw new ApiError('INVALID_INPUT');
  checked(h, input);
  if (Date.parse(input.startsAt) <= now) throw new ApiError('INVALID_INPUT');
  const id = `h${h.nextId++}`;
  const rec: HostRec = {
    eventPath: `${HOST_PREFIX}${id}`,
    offeringPath: off.offeringPath,
    title: `${input.kind === 'final' ? 'Final' : 'Midterm'}, ${off.courseCode}`,
    courseCode: off.courseCode,
    kind: input.kind,
    unitId: off.unit.id,
    startsAt: Date.parse(input.startsAt),
    endsAt: Date.parse(input.endsAt ?? ''),
    locationIds: [...(input.locationIds ?? [])],
    inPerson: input.inPerson,
    extraIsas: input.extraSlots,
    needed: 3,
    version: 1,
    cancelled: false,
    extended: false,
    notHere: [],
    substitutions: {},
    assignees: [],
  };
  h.events.push(rec);
  audit(h, 'event.created', now);
  return written(rec);
}

/**
 * The server's order: the host of the exam, then "started" (from check-in open), then
 * "cancelled", then "locked", and only then the version.
 */
function requireEditable(r: HostRec, version: number, now: number): void {
  const state = stateOf(r, now);
  if (state === 'checkin_open' || state === 'done') throw new ApiError('EVENT_STARTED');
  if (r.cancelled) throw new ApiError('INVALID_INPUT');
  if (state === 'locked') throw new ApiError('EVENT_LOCKED');
  if (version !== r.version) throw new ApiError('VERSION_CONFLICT');
}

export function update(
  h: HostState,
  input: Input<'events.update'>,
  now: number,
): Output<'events.update'> {
  const r = ownEvent(h, input.eventPath);
  requireEditable(r, input.version, now);
  const patch = input.patch;
  const keys = Object.keys(patch ?? {});
  const allowed = ['kind', 'startsAt', 'endsAt', 'locationIds', 'inPerson', 'extraSlots'];
  if (keys.length === 0 || keys.some((k) => !allowed.includes(k)))
    throw new ApiError('INVALID_INPUT');
  const start = patch.startsAt ?? new Date(r.startsAt).toISOString();
  const end = patch.endsAt ?? new Date(r.endsAt).toISOString();
  checked(h, { ...patch, startsAt: start, endsAt: end });
  Object.assign(r, {
    kind: patch.kind ?? r.kind,
    startsAt: Date.parse(start),
    endsAt: Date.parse(end),
    locationIds: patch.locationIds === undefined ? r.locationIds : [...patch.locationIds],
    inPerson: patch.inPerson ?? r.inPerson,
    extraIsas: patch.extraSlots ?? r.extraIsas,
  });
  r.version += 1;
  audit(h, 'event.updated', now);
  return written(r);
}

export function cancel(
  h: HostState,
  input: Input<'events.cancel'>,
  now: number,
): Output<'events.cancel'> {
  if (!(CANCEL_REASONS as readonly string[]).includes(input.reason))
    throw new ApiError('INVALID_INPUT');
  const r = ownEvent(h, input.eventPath);
  requireEditable(r, input.version, now);
  r.cancelled = true;
  r.version += 1;
  audit(h, 'event.cancelled', now, input.reason);
  return written(r);
}

export const SEVEN_DAYS = 7 * DAY_MS;
