import type { Auth } from 'firebase-admin/auth';
import { describe, expect, it } from 'vitest';
import { FirebaseAuthPort } from './auth';

describe('FirebaseAuthPort', () => {
  it('maps a verified token and passes the revocation flag through', async () => {
    const calls: [string, boolean][] = [];
    const auth = {
      verifyIdToken: (token: string, check: boolean) => {
        calls.push([token, check]);
        return Promise.resolve({
          uid: 'u',
          auth_time: 5,
          orgId: 'o1',
          pid: 'p1',
          amr: ['mfa', 7],
          platformOwner: true,
          firebase: { tenant: 't-1', sign_in_second_factor: 'totp' },
        });
      },
      revokeRefreshTokens: (uid: string) => {
        calls.push([uid, true]);
        return Promise.resolve();
      },
    } as unknown as Auth;
    const port = new FirebaseAuthPort(auth);
    expect(await port.verifyIdToken('tok', true)).toEqual({
      uid: 'u',
      authTime: 5,
      orgId: 'o1',
      pid: 'p1',
      tenantId: 't-1',
      secondFactor: 'totp',
      amr: ['mfa'],
      platformOwner: true,
    });
    await port.revokeRefreshTokens('u');
    expect(calls).toEqual([
      ['tok', true],
      ['u', true],
    ]);
  });
});
