import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import type { BookingRuntime, TxScope } from '@scheduler/engine-booking';
import type { ApiRuntimes } from './api-common';
import { NOW, ORG, UNIT_PATH, ctxOf } from './world-consts.fakes';
import { seedWorld } from './world-seed.fakes';
import { ContentionError, FakeStore } from './world-store.fakes';

export * from './world-consts.fakes';
export * from './world-seed.fakes';
export { FakeStore } from './world-store.fakes';

export interface ApiWorld {
  readonly store: FakeStore;
  readonly rt: ApiRuntimes;
  clock: number;
  /** Who the session resolves to; `null` is a signed-out caller. */
  ctx: Ctx | null;
  as(pid: string, role?: 'worker' | 'host' | 'unit_admin'): void;
}

function bookingOf(world: ApiWorld): BookingRuntime {
  let n = 0;
  const { store } = world;
  return {
    async transact<T>(fn: (scope: TxScope) => Promise<T>): Promise<T> {
      const { tx, commit } = store.begin();
      const result = await fn({
        tx,
        auditTx: tx,
        now: () => new Date(world.clock),
        newId: () => `id${String(++n).padStart(4, '0')}`,
      });
      commit();
      return result;
    },
    snapshot: (fn) => fn(store.reader(() => new Date(world.clock))),
    isContention: (e) => e instanceof ContentionError,
    sleep: () => Promise.resolve(),
    random: () => 0.5,
  };
}

type FakeRow = { id: string; data: never };

/** Events starting in [from, to) after the cursor (start, ID), ordered by start then ID. */
function eventsIn(
  all: FakeRow[],
  from: string,
  to: string,
  after: readonly [string, string] | undefined,
): FakeRow[] {
  const start = (r: FakeRow) => (r.data as { startsAt: string }).startsAt;
  return all
    .filter((r) => {
      const s = start(r);
      const past = after === undefined || s > after[0] || (s === after[0] && r.id > after[1]);
      return s >= from && s < to && past;
    })
    .sort((x, y) =>
      start(x) === start(y) ? x.id.localeCompare(y.id) : start(x).localeCompare(start(y)),
    );
}

function queriesOf(store: FakeStore): ApiRuntimes['queries'] {
  const rows = (prefix: string, depth: number) =>
    store
      .paths(prefix)
      .filter((p) => p.split('/').length === depth)
      .map((p) => ({ id: p.split('/')[depth - 1] as string, data: store.at(p) as never }));
  return {
    lockedEvents: (unitPath, from, to, limit) =>
      Promise.resolve(
        rows(`${unitPath}/events/`, 6)
          .filter((r) => {
            const e = r.data as { status: string; startsAt: string };
            return e.status === 'locked' && e.startsAt >= from && e.startsAt <= to;
          })
          .sort((x, y) => {
            const [p, q] = [x, y].map((r) => (r.data as { startsAt: string }).startsAt) as [
              string,
              string,
            ];
            return p === q ? x.id.localeCompare(y.id) : p.localeCompare(q);
          })
          .slice(0, limit),
      ),
    ownRequests: (unitPath, pid, limit) =>
      Promise.resolve(
        rows(`${unitPath}/overcapRequests/`, 6)
          .filter((r) => (r.data as { personId?: string }).personId === pid)
          .slice(0, limit),
      ),
    unitEvents: (unitPath, from, to, after, limit) =>
      Promise.resolve(eventsIn(rows(`${unitPath}/events/`, 6), from, to, after).slice(0, limit)),
    firstDocs: (path, limit) =>
      Promise.resolve(rows(`${path}/`, path.split('/').length + 1).slice(0, limit)),
  };
}

function seedFacts(store: FakeStore): void {
  store.seed(UNIT_PATH, { name: 'Computer Science', status: 'active' });
  store.seed(`${UNIT_PATH}/offerings/off1`, {
    termId: 't1',
    hostIds: ['h1'],
    pattern: [],
    locationId: 'r1',
    enrollment: 40,
    subject: 'CS',
    catalog: '101',
  });
  store.seed(`orgs/${ORG}/locations/r1`, { name: 'GMCS', code: '333' });
}

/** A world with a unit, offering, location, locked event and `workers`; the caller is the first worker. */
export function makeApi(workers: string[] = ['w1', 'w2'], slots = 2): ApiWorld {
  const store = new FakeStore();
  seedWorld(store, workers, slots);
  seedFacts(store);
  const world: ApiWorld = {
    store,
    clock: NOW,
    ctx: ctxOf(workers[0] ?? 'w1'),
    as: (pid, role = 'worker') => void (world.ctx = ctxOf(pid, role)),
    rt: undefined as never,
  };
  const identity = {
    transact: () =>
      world.ctx === null
        ? Promise.reject(new IdentityError('SESSION_EXPIRED', 'Please sign in.'))
        : Promise.resolve(world.ctx),
  };
  const rt: ApiRuntimes = {
    identity: identity as never,
    booking: bookingOf(world),
    view: (fn) => fn(store.reader(() => new Date(world.clock))),
    queries: queriesOf(store),
  };
  return Object.assign(world, { rt });
}
