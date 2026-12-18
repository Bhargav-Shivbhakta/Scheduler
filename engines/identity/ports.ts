import type { MembershipDoc } from './types';

/**
 * Transaction-scoped document access. Implemented by `platform/firebase`; the composition root
 * (apps/functions) wires it in. `set` is buffered and applied after all reads, so engine code
 * may read and write in any order.
 */
export interface DocTx {
  get<T>(path: string): Promise<T | undefined>;
  set(path: string, data: object): void;
  /** Buffered delete; a path already set in this transaction is refused by the adapter. */
  delete(path: string): void;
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
  /** The tenant the token was issued in (`firebase.tenant`). */
  readonly tenantId?: string;
  /** Present when a second factor was used (`firebase.sign_in_second_factor`). */
  readonly secondFactor?: string;
  /** The `mfa: true` custom claim set at sign-in from the IdP's amr evidence. */
  readonly mfa?: boolean;
  /** Custom claim set out of band on platform-owner accounts. */
  readonly platformOwner?: boolean;
}

export interface AuthPort {
  /** Rejects when the token is invalid, expired or (when `checkRevoked`) revoked. */
  verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedToken>;
  revokeRefreshTokens(uid: string): Promise<void>;
}

export interface IdentityDeps {
  readonly tx: DocTx;
  readonly auth: AuthPort;
  /** Runs after the transaction commits (never on rollback): token revocation and similar. */
  readonly afterCommit: (fn: () => Promise<void>) => void;
  readonly now: () => Date;
  readonly newId: () => string;
  /** `TRIAL_LINK_PEPPER`; lets role grants recognise the owner's own tester address (P-67). */
  readonly ownerPepper?: string;
}
