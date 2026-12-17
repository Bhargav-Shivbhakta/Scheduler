import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { claimAny, isBookingError } from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { realBookingRuntime } from './booking-wiring';
import { EVENT_PATH, eventDocs, orgDocs, slotPath, workerDocs } from './slots-seed.fakes';

export { EVENT_PATH, slotPath };

// Seeds one locked event with open slots and many workers in the Firestore emulator (generated
// test data only), then lets workers race. Used by the emulator integration and load tests.
export const ctxOf = (pid: string): Ctx => ({
  orgId: 'o1',
  pid,
  oa: false,
  units: { u1: ['worker'] },
});

export function database(): Firestore {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-scheduler' });
  return getFirestore();
}

export async function seed(workers: number, slots: number): Promise<string[]> {
  const db = database();
  // Emulator only: start from an empty organization so earlier runs leave no ledgers behind.
  await db.recursiveDelete(db.doc('orgs/o1'));
  const ids = Array.from({ length: workers }, (_, i) => `w${i + 1}`);
  const docs = [...orgDocs(), ...eventDocs(slots), ...ids.flatMap(workerDocs)];
  await Promise.all(docs.map(([path, data]) => db.doc(path).set(data)));
  return ids;
}

export interface RaceResult {
  readonly winners: number;
  readonly busy: number;
  readonly attempts: number;
  /** How many attempts ended in each error code (or WON), as the caller saw it. */
  readonly byCode: Record<string, number>;
  /** The error code each loser ended with. */
  readonly loserFinal: string[];
  readonly txFailures: Record<string, { count: number; totalMs: number }>;
}

interface Tally {
  attempts: number;
  byCode: Record<string, number>;
  /** Why transactions failed inside the engine: error code or name, with how long each took. */
  txFailures: Record<string, { count: number; totalMs: number }>;
}

/** The real runtime, with every failed transaction counted by its error (diagnostics only). */
function observed(rt: BookingRuntime, tally: Tally): BookingRuntime {
  return {
    ...rt,
    async transact(fn) {
      const t0 = Date.now();
      let first = '';
      const seen =
        <A extends unknown[], R>(f: (...a: A) => R) =>
        (...a: A): R => {
          first ||= String(a[0]).replace(/w\d+/g, 'w#');
          return f(...a);
        };
      try {
        return await rt.transact((scope) =>
          fn({
            ...scope,
            tx: {
              ...scope.tx,
              get: seen(scope.tx.get) as never,
              list: seen(scope.tx.list) as never,
            },
          }),
        );
      } catch (e) {
        const x = e as { code?: unknown; name?: string; reason?: string };
        const key = `${String(x.code ?? x.name)}${x.reason ? '/' + x.reason : ''} first=${first}`;
        const row = (tally.txFailures[key] ??= { count: 0, totalMs: 0 });
        row.count += 1;
        row.totalMs += Date.now() - t0;
        throw e;
      }
    },
  };
}

/** One worker asks for any free slot; BUSY_RETRY is retried (as the app would), SLOT_TAKEN is final.
 *  At most 10 attempts, so a worker never trips the 10-per-10-seconds rate limit (R-CLM-035). */
async function worker(pid: string, event: string, rt: BookingRuntime, tally: Tally) {
  let last = 'NONE';
  for (let round = 0; round < 10; round += 1) {
    tally.attempts += 1;
    try {
      await claimAny(ctxOf(pid), event, rt);
      tally.byCode['WON'] = (tally.byCode['WON'] ?? 0) + 1;
      return 'WON';
    } catch (e) {
      if (!isBookingError(e)) throw e;
      last = e.code;
      const key = e.reason === undefined ? e.code : `${e.code}/${e.reason}`;
      tally.byCode[key] = (tally.byCode[key] ?? 0) + 1;
      if (e.code !== 'BUSY_RETRY') return last;
      await new Promise((r) => setTimeout(r, 50 + Math.random() * 200));
    }
  }
  return last;
}

/**
 * Simultaneous arrivals by default. `staggerMs` starts workers that many milliseconds apart (test only,
 * never production): the emulator's pessimistic locks abort truly simultaneous claimants, so the
 * "losers are told SLOT_TAKEN" check uses arrivals in sequence; simultaneous contention is measured on
 * staging (T-38, T-39).
 */
export async function race(workers: string[], staggerMs = 0): Promise<RaceResult> {
  const tally: Tally = { attempts: 0, byCode: {}, txFailures: {} };
  const rt = observed(realBookingRuntime(), tally);
  const results = await Promise.all(
    workers.map(async (w, i) => {
      if (staggerMs > 0) await new Promise((r) => setTimeout(r, i * staggerMs));
      return worker(w, EVENT_PATH, rt, tally);
    }),
  );
  return {
    winners: results.filter((r) => r === 'WON').length,
    busy: tally.byCode['BUSY_RETRY'] ?? 0,
    attempts: tally.attempts,
    byCode: tally.byCode,
    loserFinal: results.filter((r) => r !== 'WON'),
    txFailures: tally.txFailures,
  };
}

export interface Outcome {
  readonly assignees: string[];
  readonly ledgerMinutes: number;
  readonly bookedSlots: number;
}

export async function outcome(workers: string[], slots: number): Promise<Outcome> {
  const db = database();
  const assignees: string[] = [];
  for (let n = 1; n <= slots; n += 1) {
    const a = (await db.doc(`${slotPath(n)}/private/assignment`).get()).data();
    if (a?.['assigneeId']) assignees.push(a['assigneeId'] as string);
  }
  let ledgerMinutes = 0;
  let bookedSlots = 0;
  for (const w of workers) {
    const ledgers = await db.collection(`orgs/o1/people/${w}/ledgers`).get();
    ledgerMinutes += ledgers.docs.reduce((sum, d) => sum + (d.data()['workMinutes'] as number), 0);
    bookedSlots += (
      (await db.doc(`orgs/o1/people/${w}/booking/t1`).get()).data()?.['assignments'] as unknown[]
    ).length;
  }
  return { assignees, ledgerMinutes, bookedSlots };
}
