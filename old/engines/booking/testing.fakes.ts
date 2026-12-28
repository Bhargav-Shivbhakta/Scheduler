import type { BookingRuntime, TxScope } from './ports';
import { NOW, UNIT_PATH, iso, slotPath } from './testing.consts.fakes';
import { eventDoc, seedWorld, slotDoc } from './testing.seed.fakes';
import { ContentionError, FakeStore } from './testing.store.fakes';

export { ContentionError, FakeStore };
export * from './testing.consts.fakes';
export * from './testing.seed.fakes';
export { codeOf, domainEventId, errorOf, trailDocs } from './testing.helpers.fakes';

export interface World {
  readonly store: FakeStore;
  readonly runtime: BookingRuntime;
  clock: number;
  readonly sleeps: number[];
  /** Runs once inside the next transaction attempt, after its reads and before its commit. */
  interfere: (() => Promise<void>) | null;
  /** Transactions the hook skips first (a claim's own rate-limit transaction comes before it). */
  interfereSkip: number;
  /** How many attempts `transact` has started. */
  attempts: number;
  /** Makes every commit fail with contention while above zero (counts down). */
  alwaysContend: boolean;
  /** Ordinals of `transact` calls (1-based) whose commit fails with contention. */
  readonly contendAttempts: Set<number>;
  /** Runs just before the `transact` call with that ordinal starts (a rival acts in between). */
  readonly before: Map<number, () => void>;
}

/** Runs the one-shot interference hook after the transaction body, once its skips are used up. */
async function runHook(world: World): Promise<void> {
  if (world.interfere === null) return;
  if (world.interfereSkip > 0) {
    world.interfereSkip -= 1;
    return;
  }
  const hook = world.interfere;
  world.interfere = null;
  await hook();
}

function blankWorld(store: FakeStore): World {
  return {
    store,
    clock: NOW,
    sleeps: [],
    interfere: null,
    interfereSkip: 0,
    attempts: 0,
    alwaysContend: false,
    contendAttempts: new Set(),
    before: new Map(),
    runtime: undefined as never,
  };
}

export function makeWorld(workers: string[] = ['w1', 'w2'], slots = 2): World {
  const store = new FakeStore();
  seedWorld(store, workers, slots);
  let n = 0;
  const world = blankWorld(store);
  const runtime: BookingRuntime = {
    async transact<T>(fn: (scope: TxScope) => Promise<T>): Promise<T> {
      world.attempts += 1;
      world.before.get(world.attempts)?.();
      const { tx, commit } = store.begin();
      const scope: TxScope = {
        tx,
        auditTx: tx,
        now: () => new Date(world.clock),
        newId: () => `id${String(++n).padStart(4, '0')}`,
      };
      const result = await fn(scope);
      await runHook(world);
      if (world.alwaysContend || world.contendAttempts.has(world.attempts))
        throw new ContentionError();
      commit();
      return result;
    },
    snapshot: (fn) => fn(store.reader(() => new Date(world.clock))),
    isContention: (e) => e instanceof ContentionError,
    sleep: (ms) => Promise.resolve(void world.sleeps.push(ms)),
    random: () => 0.5,
  };
  return Object.assign(world, { runtime });
}

/** Another locked event of the unit (slots s1..sN open), at `startMs` for `minutes`. */
export function seedEvent(store: FakeStore, id: string, startMs: number, slots = 1, minutes = 60) {
  const times = { startsAt: iso(startMs), endsAt: iso(startMs + minutes * 60_000) };
  const path = `${UNIT_PATH}/events/${id}`;
  store.seed(path, eventDoc({ ...times, requiredSlots: slots }));
  for (let n = 1; n <= slots; n += 1)
    store.seed(slotPath(n, id), slotDoc({ ...times, eventId: id }));
  return path;
}
