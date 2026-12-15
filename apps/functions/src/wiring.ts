import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { FirebaseAuthPort, runInTransaction } from '@scheduler/platform-firebase';
import type { Runtime } from './identity-handlers';

/** Composition root: real Firestore transaction and Auth adapters behind the engine's ports. */
export function realRuntime(): Runtime {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  const auth = new FirebaseAuthPort(getAuth());
  return {
    transact: (fn) =>
      runInTransaction(db, (tx) =>
        fn({ tx, auth, now: () => new Date(), newId: () => randomUUID().replaceAll('-', '') }),
      ),
  };
}
