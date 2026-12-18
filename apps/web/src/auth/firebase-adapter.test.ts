import { describe, expect, it } from 'vitest';
import { resendLeft, RESEND_SECONDS } from './email-link';
import { failureOf } from './firebase-errors';
import { readFirebaseConfig } from './firebase-config';
import { sessionOf } from './firebase-session';
import { linkUrl } from './firebase-auth';
import { DEFAULT_INACTIVITY_MS, DEFAULT_MAX_MS, SignInError } from './session';

const ENV = {
  VITE_FIREBASE_API_KEY: 'k',
  VITE_FIREBASE_AUTH_DOMAIN: 'd.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'p',
  VITE_TRIAL_TENANT_ID: 't-1',
  VITE_APPCHECK_SITE_KEY: 's',
  VITE_UNIVERSITY_NAME: 'SDSU (trial)',
};

describe('failures of the sign-in steps', () => {
  it('[R-SEC-064] a used or old link is LINK_EXPIRED, whatever the SDK says', () => {
    expect(failureOf({ code: 'auth/invalid-action-code' })).toBe('LINK_EXPIRED');
    expect(failureOf({ code: 'auth/expired-action-code' })).toBe('LINK_EXPIRED');
  });

  it('[R-SEC-064] another address than the link was sent to is ADDRESS_MISMATCH', () => {
    expect(failureOf({ code: 'auth/invalid-email' })).toBe('ADDRESS_MISMATCH');
  });

  it('[R-SEC-064] the typed codes of the blocking functions are read from the error text', () => {
    const wrap = (c: string) => ({
      code: 'auth/internal-error',
      message: `Firebase: Error (auth/internal-error). BLOCKING_FUNCTION_ERROR_RESPONSE ${c}`,
    });
    for (const c of [
      'NOT_ON_ROSTER',
      'WRONG_ACCOUNT',
      'ORG_INACTIVE',
      'LINK_EXPIRED',
      'RATE_LIMITED',
    ])
      expect(failureOf(wrap(c))).toBe(c);
    expect(failureOf({ code: 'auth/internal-error', customData: { m: 'RATE_LIMITED' } })).toBe(
      'RATE_LIMITED',
    );
  });

  it('[R-SEC-064] too many requests is RATE_LIMITED; anything unknown is FAILED and shows no text', () => {
    expect(failureOf({ code: 'auth/too-many-requests' })).toBe('RATE_LIMITED');
    expect(failureOf({ code: 'auth/network-request-failed', message: 'x' })).toBe('FAILED');
    expect(failureOf('boom')).toBe('FAILED');
    expect(failureOf(null)).toBe('FAILED');
    expect(failureOf(new SignInError('ORG_INACTIVE'))).toBe('ORG_INACTIVE');
  });
});

describe('the build settings and the session', () => {
  it('[R-SEC-060] settings are complete only when every one is present', () => {
    expect(readFirebaseConfig(ENV)?.tenantId).toBe('t-1');
    for (const key of Object.keys(ENV).filter(
      (k) => !['VITE_UNIVERSITY_NAME', 'VITE_TRIAL_TENANT_ID'].includes(k),
    ))
      expect(readFirebaseConfig({ ...ENV, [key]: '  ' })).toBeUndefined();
    expect(readFirebaseConfig({ ...ENV, VITE_TRIAL_TENANT_ID: '' })?.tenantId).toBe('');
    expect(readFirebaseConfig({})).toBeUndefined();
  });

  it('[R-SEC-007] the session limits count from the sign-in and use the organization defaults', () => {
    const config = readFirebaseConfig(ENV);
    if (config === undefined) throw new Error('config');
    const s = sessionOf({ authTime: 1_000 }, config, 5_000_000);
    expect(s).toMatchObject({
      trial: true,
      startedAt: 1_000_000,
      inactivityMs: DEFAULT_INACTIVITY_MS,
      maxMs: DEFAULT_MAX_MS,
      orgName: 'SDSU (trial)',
      timeZone: 'America/Los_Angeles',
    });
    expect(sessionOf({ authTime: 9_999_999 }, config, 5_000_000).startedAt).toBe(5_000_000);
  });

  it('[R-SEC-063] the link comes back to the finish page, or to the owner page for the owner', () => {
    const here = { origin: 'https://app.example', pathname: '/' };
    expect(linkUrl('tester', here)).toBe('https://app.example/#/signin/finish');
    expect(linkUrl('owner', here)).toBe('https://app.example/#/owner/trial');
  });
});

it('[R-SEC-064] the resend countdown runs 60 seconds and stops at 0', () => {
  expect(resendLeft(0, 0)).toBe(RESEND_SECONDS);
  expect(resendLeft(0, 1_999)).toBe(59);
  expect(resendLeft(0, 59_999)).toBe(1);
  expect(resendLeft(0, 60_000)).toBe(0);
  expect(resendLeft(0, 600_000)).toBe(0);
});
