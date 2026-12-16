import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { claimSlot, isBookingError } from '@scheduler/engine-booking';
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
}

/** One worker tries each slot in turn until one is theirs or all are taken (as the app would). */
async function worker(
  pid: string,
  slots: number,
  rt: BookingRuntime,
  tally: { busy: number; tries: number },
) {
  const first = Number(pid.slice(1)) % slots;
  for (let round = 0; round < 3; round += 1) {
    for (let i = 0; i < slots; i += 1) {
      const n = ((first + i) % slots) + 1;
      tally.tries += 1;
      try {
        await claimSlot(ctxOf(pid), slotPath(n), rt);
        return true;
      } catch (e) {
        if (!isBookingError(e)) throw e;
        if (e.code === 'BUSY_RETRY') tally.busy += 1;
      }
    }
  }
  return false;
}

export async function race(workers: string[], slots: number): Promise<RaceResult> {
  const rt = realBookingRuntime();
  const tally = { busy: 0, tries: 0 };
  const results = await Promise.all(workers.map((w) => worker(w, slots, rt, tally)));
  return { winners: results.filter(Boolean).length, busy: tally.busy, attempts: tally.tries };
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
