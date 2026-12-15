import type { MembershipDoc } from './types';

/**
 * Transaction-scoped document access. Implemented by `platform/firebase`; the composition root
 * (apps/functions) wires it in. `set` is buffered and applied after all reads, so engine code
 * may read and write in any order.
 */
export interface DocTx {
  get<T>(path: string): Promise<T | undefined>;
  set(path: string, data: object): void;
  /** First document in `collectionPath` whose `field` equals `value`. */
  findOne<T>(
    collectionPath: string,
    field: string,
    value: string,
  ): Promise<{ readonly id: string; readonly data: T } | undefined>;
  /** Every membership of one person in one organization, across units. */
  listMemberships(
    orgId: string,
    pid: string,
  ): Promise<readonly { readonly unitId: string; readonly data: MembershipDoc }[]>;
}

export interface VerifiedToken {
  readonly uid: string;
  /** Seconds since epoch of the sign-in that produced the token. */
  readonly authTime: number;
  readonly orgId?: unknown;
  readonly pid?: unknown;
}

export interface AuthPort {
  /** Rejects when the token is invalid, expired or (when `checkRevoked`) revoked. */
  verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedToken>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

export interface IdentityDeps {
  readonly tx: DocTx;
  readonly auth: AuthPort;
  readonly now: () => Date;
  readonly newId: () => string;
}
