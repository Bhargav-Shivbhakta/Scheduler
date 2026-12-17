import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { createBookingPort, createSlotPort } from '@scheduler/engine-booking';
import type { BookingRuntime, BookingTx } from '@scheduler/engine-booking';
import type { FirestoreDocTx } from '@scheduler/platform-firebase';
import {
  FirebaseAuthPort,
  createDueForLockQuery,
  isContention,
  runInTransaction,
  runSnapshot,
} from '@scheduler/platform-firebase';
import type { CalendarHandlerDeps, CalendarRuntime } from './calendar-handlers';

export function database(): Firestore {
  if (getApps().length === 0) initializeApp();
  return getFirestore();
}

/**
 * The one transaction object the engines see: the platform adapter's buffered writes, with the
 * Calendar's bounded `list` (at most 500 documents, never silently cut short).
 */
export function engineTx(t: FirestoreDocTx): BookingTx & CalendarHandlerDeps['tx'] {
  return {
    get: (path) => t.get(path),
    set: (path, data) => t.set(path, data),
    delete: (path) => t.delete(path),
    list: (path) => t.listAll(path),
    listPage: (path, o) => t.listPage(path, o),
    findOne: (path, field, value) => t.findOne(path, field, value),
    listMemberships: (orgId, pid) => t.listMemberships(orgId, pid),
  } as BookingTx & CalendarHandlerDeps['tx'];
}

const newId = (): string => randomUUID().replaceAll('-', '');

/** Calendar handlers with the real Booking ports (slots and busy time) and the lock query. */
export function realCalendarRuntime(): CalendarRuntime {
  const db = database();
  const auth = new FirebaseAuthPort(getAuth());
  return {
    async transact(fn) {
      let hooks: (() => Promise<void>)[] = [];
      const result = await runInTransaction(db, (raw) => {
        hooks = []; // a retried transaction starts over
        const now = () => new Date();
        const deps: CalendarHandlerDeps = {
          tx: engineTx(raw),
          auditTx: raw,
          auth,
          afterCommit: (hook) => void hooks.push(hook),
          now,
          newId,
          slots: createSlotPort(now),
          bookings: createBookingPort(now),
          due: createDueForLockQuery(db),
        };
        return fn(deps);
      });
      await Promise.allSettled(hooks.map((hook) => hook()));
      return result;
    },
  };
}

/**
 * Booking runs each attempt in ONE Firestore transaction attempt (`maxAttempts: 1`), so the
 * engine's own retry (R-CLM-018) is the only retry and every attempt re-reads everything.
 */
export function realBookingRuntime(): BookingRuntime {
  const db = database();
  return {
    transact: (fn) =>
      runInTransaction(
        db,
        (raw) => fn({ tx: engineTx(raw), auditTx: raw, now: () => new Date(), newId }),
        { maxAttempts: 1 },
      ),
    snapshot: (fn) => runSnapshot(db, fn),
    isContention,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    random: () => Math.random(),
  };
}
