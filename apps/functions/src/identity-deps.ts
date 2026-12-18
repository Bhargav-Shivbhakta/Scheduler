import { randomUUID } from 'node:crypto';
import type { Binding } from './pepper-bound';
import type { AuthPort, DocTx, IdentityDeps } from '@scheduler/engine-identity';

export const newIdentityId = (): string => randomUUID().replaceAll('-', '');

/**
 * The identity engine's deps as every real wiring builds them. The owner pepper comes from the
 * environment here, once, so no wiring can leave it out: without it every host and unit admin
 * grant would be refused as the owner's own address (R-ACC-023, T-83).
 */
// @rule R-ACC-023
export function identityDepsOf(
  parts: {
    readonly tx: DocTx;
    readonly auth: AuthPort;
    readonly afterCommit: (fn: () => Promise<void>) => void;
    readonly now?: () => Date;
    readonly newId?: () => string;
  },
  binding: Binding,
  env: NodeJS.ProcessEnv = process.env,
): IdentityDeps {
  return {
    tx: parts.tx,
    auth: parts.auth,
    afterCommit: parts.afterCommit,
    now: parts.now ?? (() => new Date()),
    newId: parts.newId ?? newIdentityId,
    // Read only when the function bound the secret; otherwise the owner check fails closed.
    ownerPepper: binding.bound ? env['TRIAL_LINK_PEPPER'] : undefined,
  };
}
