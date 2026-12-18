import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { FirebaseAuthPort, runInTransaction } from '@scheduler/platform-firebase';
import { identityDepsOf } from './identity-deps';
import type { Binding } from './pepper-bound';
import type { Runtime } from './identity-handlers';

/** Composition root: real Firestore transaction and Auth adapters behind the engine's ports. */
export function realRuntime(binding: Binding): Runtime {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  const auth = new FirebaseAuthPort(getAuth());
  return {
    async transact(fn) {
      let hooks: (() => Promise<void>)[] = [];
      const result = await runInTransaction(db, (tx) => {
        hooks = []; // a retried transaction starts over
        const afterCommit = (hook: () => Promise<void>) => void hooks.push(hook);
        return fn({ ...identityDepsOf({ tx, auth, afterCommit }, binding), auditTx: tx });
      });
      // Best effort: tokensValidAfter already rejects old tokens if a revoke fails.
      await Promise.allSettled(hooks.map((hook) => hook()));
      return result;
    },
  };
}
