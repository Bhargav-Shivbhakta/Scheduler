import type { Auth } from 'firebase-admin/auth';

export interface VerifiedTokenRead {
  readonly uid: string;
  readonly authTime: number;
  readonly orgId?: unknown;
  readonly pid?: unknown;
  readonly tenantId?: string;
  readonly secondFactor?: string;
  readonly mfa?: boolean;
  readonly platformOwner?: boolean;
}

/** Auth adapter: verifies ID tokens (optionally against revocation) and revokes refresh tokens. */
export class FirebaseAuthPort {
  constructor(private readonly auth: Auth) {}

  async verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedTokenRead> {
    const t = await this.auth.verifyIdToken(idToken, checkRevoked);
    return {
      uid: t.uid,
      authTime: t.auth_time,
      orgId: t.orgId,
      pid: t.pid,
      tenantId: t.firebase.tenant,
      secondFactor: t.firebase.sign_in_second_factor,
      mfa: t.mfa === true,
      platformOwner: t.platformOwner === true,
    };
  }

  async revokeRefreshTokens(uid: string): Promise<void> {
    await this.auth.revokeRefreshTokens(uid);
  }
}
