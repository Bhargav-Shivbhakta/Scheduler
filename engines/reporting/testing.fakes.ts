import type { Ctx } from '../identity';
import type {
  EventLister,
  ReportScope,
  ShiftFact,
  ShiftPage,
  ShiftRange,
  ShiftSource,
} from './index';
import type { ReportCopy } from './types';
import { FakeStore } from './testing.store.fakes';

export const ORG = 'o1';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const OTHER_UNIT_PATH = `orgs/${ORG}/units/u2`;
export const TZ = 'America/Los_Angeles';
/** Thursday 2027-04-01 12:00 PDT. */
export const NOW = Date.UTC(2027, 3, 1, 19, 0);

export const COPY: ReportCopy = {
  notice: 'NOTICE: not a timesheet and not the official record.',
  filePrefix: 'summary',
  statusLabels: {
    present: 'Checked in',
    missing: 'No check-in recorded',
    pending: 'Not recorded yet',
    contested: 'Under review (worker asked for a correction)',
    corrected: 'Corrected by {role}',
    not_run: 'Not run',
    substitute_pending: 'Walk-in waiting',
    substituted: 'Covered by another',
    walk_in_not_approved: 'Walk-in not approved',
  },
  canChange: 'Can still change until {date}',
  updated: 'Updated {date}',
  inUnitOnly: 'in {unit} only',
  generated: 'Generated {date}',
  methodLabels: {
    code: 'By code',
    host: 'By host',
    admin_confirm: 'Confirmed by coordinator',
    admin_correction: 'By admin correction',
    walk_in: 'Walk-in',
  },
  roleLabels: { host: 'Host', admin: 'Admin' },
  totalLabels: {
    part: 'Scheduled minutes, this part',
    partCheckedIn: 'Scheduled minutes of shifts with a check-in, this part',
    monthSoFar: 'Scheduled minutes, {month} so far',
    monthSoFarCheckedIn: 'Scheduled minutes of shifts with a check-in, {month} so far',
    monthAll: 'Scheduled minutes, all of {month}',
    monthAllCheckedIn: 'Scheduled minutes of shifts with a check-in, all of {month}',
  },
  afterStart: 'Checked in at {time}, after the event started',
  hrNote: 'Not a timesheet: use your HR timesheet.',
  notFinal: 'Not final. Ready on {date}.',
};

export const ctxOf = (
  pid: string,
  role: 'worker' | 'host' | 'unit_admin',
  unit = UNIT,
  oa = false,
): Ctx => ({ orgId: ORG, pid, oa, units: { [unit]: [role] } });
export const admin = (): Ctx => ctxOf('a1', 'unit_admin');
export const orgAdmin = (): Ctx => ({ orgId: ORG, pid: 'oa1', oa: true, units: {} });

export function fact(over: Partial<ShiftFact> = {}): ShiftFact {
  return {
    personId: 'w1',
    eventId: 'e1',
    slotPath: `${UNIT_PATH}/events/e1/slots/s1`,
    course: 'CS 160',
    title: 'Midterm 2',
    startsAt: Date.UTC(2027, 3, 1, 17, 0),
    endsAt: Date.UTC(2027, 3, 1, 18, 50),
    creditMinutes: 150,
    status: 'present',
    method: 'code',
    checkedInAt: Date.UTC(2027, 3, 1, 16, 50),
    confirmedByRole: null,
    changeableUntil: null,
    changedAt: null,
    contestRef: null,
    ...over,
  };
}

export function seedOrg(store: FakeStore): void {
  store.seed(`orgs/${ORG}`, { status: 'active' });
  store.seed(`orgs/${ORG}/public/profile`, { name: 'University', timezone: TZ });
  store.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  store.seed(UNIT_PATH, { name: 'Computer Science', status: 'active' });
  store.seed(OTHER_UNIT_PATH, { name: 'Chemistry', status: 'active' });
  for (const [id, name] of [
    ['w1', 'Avery Quinn'],
    ['w2', 'Blake Reed'],
    ['w3', 'Casey Lee'],
  ])
    store.seed(`orgs/${ORG}/people/${id}`, { displayName: name, status: 'active' });
}

/** A source that answers from a fixed list, honours the range and the limit, and logs its calls. */
export function fakeSource(byUnit: Record<string, ShiftFact[]>): ShiftSource & {
  readonly calls: { who: string; unitPath: string; range: ShiftRange }[];
} {
  const calls: { who: string; unitPath: string; range: ShiftRange }[] = [];
  const answer = (who: string, ctx: Ctx, unitPath: string, range: ShiftRange, limit: number) => {
    calls.push({ who, unitPath, range });
    const all = (byUnit[unitPath] ?? [])
      .filter((f) => f.startsAt >= range.fromMs && f.startsAt < range.toMs)
      .filter((f) => who === 'unit' || f.personId === ctx.pid);
    const page: ShiftPage = { facts: all.slice(0, limit), truncated: all.length > limit };
    return Promise.resolve(page);
  };
  return {
    calls,
    unitShifts: (ctx, unitPath, range, _scope, limit) =>
      answer('unit', ctx, unitPath, range, limit),
    ownShifts: (ctx, unitPath, range, _scope, limit) => answer('own', ctx, unitPath, range, limit),
  };
}

export interface World {
  readonly store: FakeStore;
  clock: number;
  run<T>(fn: (scope: ReportScope) => Promise<T>): Promise<T>;
  readonly audit: () => Record<string, unknown>[];
}

export function makeWorld(): World {
  const store = new FakeStore();
  seedOrg(store);
  let n = 0;
  const world: World = {
    store,
    clock: NOW,
    async run(fn) {
      const { tx, commit } = store.begin();
      const scope = {
        tx,
        hoursTx: tx,
        auditTx: tx,
        now: () => new Date(world.clock),
        newId: () => `id${String(++n).padStart(4, '0')}`,
      } as ReportScope;
      const result = await fn(scope);
      commit();
      return result;
    },
    audit: () =>
      store.paths(`orgs/${ORG}/audit/`).map((p) => store.at(p) as Record<string, unknown>),
  };
  return world;
}

/** Lists event IDs of a unit in a range from the store, oldest first, after an ID. */
export function storeLister(store: FakeStore): EventLister {
  return (unitPath, range, afterId, limit) => {
    const all = store
      .paths(`${unitPath}/events/`)
      .filter((p) => !p.slice(unitPath.length + 8).includes('/'))
      .map((p) => ({
        id: p.slice(unitPath.length + 8),
        at: Date.parse((store.at(p) as { startsAt: string }).startsAt),
      }))
      .filter((e) => e.at >= range.fromMs && e.at < range.toMs)
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    const start = afterId === undefined ? 0 : all.findIndex((e) => e.id === afterId) + 1;
    const ids = all.slice(start, start + limit).map((e) => e.id);
    return Promise.resolve(
      start + limit < all.length ? { ids, next: ids[ids.length - 1] as string } : { ids },
    );
  };
}

export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}
