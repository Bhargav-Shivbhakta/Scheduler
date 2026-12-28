import type { AuthPort, VerifiedToken } from './ports';

/** Fake auth provider: tokens are registered by the test; revoked users fail checked verification. */
export class FakeAuth implements AuthPort {
  readonly tokens = new Map<string, VerifiedToken>();
  readonly revokedUids = new Set<string>();
  readonly revokeCalls: string[] = [];

  issue(idToken: string, token: VerifiedToken): void {
    this.tokens.set(idToken, token);
  }

  verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedToken> {
    const token = this.tokens.get(idToken);
    if (!token) return Promise.reject(new Error('bad token'));
    if (checkRevoked && this.revokedUids.has(token.uid))
      return Promise.reject(new Error('revoked'));
    return Promise.resolve(token);
  }

  revokeRefreshTokens(uid: string): Promise<void> {
    this.revokedUids.add(uid);
    this.revokeCalls.push(uid);
    return Promise.resolve();
  }
}
