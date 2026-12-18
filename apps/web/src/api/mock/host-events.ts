import { ApiError } from '../errors';
import { CANCEL_REASONS, EXAM_KINDS, type Input, type Output } from '../types';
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

export function hostSlots(
  h: HostState,
  input: Input<'slots.hostSlots'>,
): Output<'slots.hostSlots'> {
  const r = ownEvent(h, input.eventPath);
  const checked = r.assignees.filter((a) => a.status === 'checked_in').length;
  return {
    open: Math.max(0, r.needed + r.extraIsas - r.assignees.length),
    assigned: r.assignees.length - checked,
    checked_in: checked,
  };
}

function checked(h: HostState, r: Partial<Input<'events.create'>>): void {
  const start = Date.parse(r.startsAt ?? '');
  const end = Date.parse(r.endsAt ?? '');
  const kindOk = r.kind !== undefined && (EXAM_KINDS as readonly string[]).includes(r.kind);
  const place = (r.locationIds ?? []).every((id) => h.locations.some((l) => l.id === id));
  const extra = r.requestedExtraSlots;
  const extraOk = extra === undefined || (Number.isInteger(extra) && extra >= 0 && extra <= 10);
  if (!kindOk || !(start < end) || !place || !extraOk) throw new ApiError('INVALID_INPUT');
}

export function create(
  h: HostState,
  input: Input<'events.create'>,
  now: number,
): Output<'events.create'> {
  requireHost(h);
  const off = h.offerings.find((o) => o.offeringPath === input.offeringPath);
  if (off === undefined) throw new ApiError('NOT_AUTHORIZED');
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
    endsAt: Date.parse(input.endsAt),
    locationIds: [...input.locationIds],
    inPerson: input.inPerson,
    extraIsas: input.requestedExtraSlots,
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
  return { event: eventView(h, rec, now) };
}

/** Where the server refuses a change: locked (unit admins only) or from check-in open. */
function requireEditable(r: HostRec, now: number): void {
  const state = stateOf(r, now);
  if (state === 'posted') return;
  throw new ApiError(state === 'locked' ? 'EVENT_LOCKED' : 'EVENT_STARTED');
}

export function update(
  h: HostState,
  input: Input<'events.update'>,
  now: number,
): Output<'events.update'> {
  const r = ownEvent(h, input.eventPath);
  if (input.version !== r.version) throw new ApiError('VERSION_CONFLICT');
  requireEditable(r, now);
  const next = {
    kind: r.kind,
    startsAt: new Date(r.startsAt).toISOString(),
    endsAt: new Date(r.endsAt).toISOString(),
    locationIds: r.locationIds,
    inPerson: r.inPerson,
    requestedExtraSlots: r.extraIsas,
    ...stripped(input),
  };
  checked(h, next);
  Object.assign(r, {
    kind: next.kind,
    startsAt: Date.parse(next.startsAt),
    endsAt: Date.parse(next.endsAt),
    locationIds: [...next.locationIds],
    inPerson: next.inPerson,
    extraIsas: next.requestedExtraSlots,
  });
  r.version += 1;
  audit(h, 'event.updated', now);
  return { event: eventView(h, r, now) };
}

const stripped = (i: Input<'events.update'>) => {
  const rest: Record<string, unknown> = { ...i };
  delete rest['eventPath'];
  delete rest['version'];
  return rest as Omit<typeof i, 'eventPath' | 'version'>;
};

export function cancel(
  h: HostState,
  input: Input<'events.cancel'>,
  now: number,
): Output<'events.cancel'> {
  const r = ownEvent(h, input.eventPath);
  if (!(CANCEL_REASONS as readonly string[]).includes(input.reasonCode))
    throw new ApiError('INVALID_INPUT');
  if (input.version !== r.version) throw new ApiError('VERSION_CONFLICT');
  requireEditable(r, now);
  r.cancelled = true;
  r.version += 1;
  audit(h, 'event.cancelled', now, input.reasonCode);
  return { cancelled: true };
}

export const SEVEN_DAYS = 7 * DAY_MS;
