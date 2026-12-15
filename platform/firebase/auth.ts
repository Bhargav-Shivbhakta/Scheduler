import type { Auth } from 'firebase-admin/auth';

export interface VerifiedTokenRead {
  readonly uid: string;
  readonly authTime: number;
  readonly orgId?: unknown;
  readonly pid?: unknown;
}

/** Auth adapter: verifies ID tokens (optionally against revocation) and revokes refresh tokens. */
export class FirebaseAuthPort {
  constructor(private readonly auth: Auth) {}

  async verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedTokenRead> {
    const t = await this.auth.verifyIdToken(idToken, checkRevoked);
    return { uid: t.uid, authTime: t.auth_time, orgId: t.orgId, pid: t.pid };
  }

  async revokeRefreshTokens(uid: string): Promise<void> {
    await this.auth.revokeRefreshTokens(uid);
  }
}
