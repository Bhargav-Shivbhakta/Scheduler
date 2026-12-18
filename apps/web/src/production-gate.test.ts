import { describe, expect, it } from 'vitest';
import { createAuthSeam } from './auth/seam';
import { UNCONFIGURED_MARKER } from './auth/unconfigured-auth';
import legalConfig from './legal-config.json';
import { productionProblems, type GateInput } from './production-gate';

const READY: GateInput = {
  legal: {
    draft: false,
    operator: 'Example Operator LLC',
    privacyContact: 'privacy@operator.example',
    placeholders: legalConfig.placeholders,
  },
  files: { 'dist/assets/index.js': 'console.log("clean build","AIza-test-key")' },
  env: {
    VITE_API_MODE: 'http',
    VITE_UNIVERSITY_NAME: 'Real State University',
    PRIVACY_CONTACT: 'privacy@operator.example',
    VITE_PRIVACY_CONTACT: 'privacy@operator.example',
    VITE_FIREBASE_API_KEY: 'AIza-test-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'demo',
    VITE_TRIAL_TENANT_ID: 'tenant-1',
    VITE_APPCHECK_SITE_KEY: 'site-key',
  },
};

describe('R-PRV-034: one privacy contact', () => {
  it('[R-PRV-034] the function setting, the web setting and the legal file must be equal and real', () => {
    const withEnv = (e: Record<string, string>) => ({ ...READY, env: { ...READY.env, ...e } });
    expect(productionProblems(READY).contact).toEqual([]);
    expect(
      productionProblems(withEnv({ PRIVACY_CONTACT: 'other@operator.example' })).contact,
    ).toHaveLength(1);
    expect(
      productionProblems(withEnv({ VITE_PRIVACY_CONTACT: 'other@operator.example' })).contact,
    ).toHaveLength(1);
    expect(productionProblems(withEnv({ PRIVACY_CONTACT: '' })).contact).toHaveLength(1);
    const ph = legalConfig.placeholders[0] ?? '';
    expect(
      productionProblems(withEnv({ PRIVACY_CONTACT: ph, VITE_PRIVACY_CONTACT: ph })).contact,
    ).toHaveLength(1);
  });
});

describe('R-ACC-027: the release needs the owner list and its canary', () => {
  it('[R-ACC-027] a release without a past OWNER_LIST_VERIFIED date is blocked, and one with it passes', () => {
    expect(productionProblems(READY).ownerList).toHaveLength(1);
    const env = (v: string) => ({ ...READY, env: { ...READY.env, OWNER_LIST_VERIFIED: v } });
    expect(productionProblems(env('2026-12-01')).ownerList).toEqual([]);
    expect(productionProblems(env('next week')).ownerList).toHaveLength(1);
    expect(productionProblems(env('2999-01-01')).ownerList).toHaveLength(1);
  });
});

describe('R-SEC-060: the production gate', () => {
  it('[R-SEC-060] passes a production build with approved legal details', () => {
    expect(productionProblems(READY).build).toEqual([]);
    expect(productionProblems(READY).legal).toEqual([]);
  });

  it('[R-SEC-060] fails while legal.draft is true', () => {
    const r = productionProblems({ ...READY, legal: { ...READY.legal, draft: true } });
    expect(r.legal).toEqual([
      'legal.draft is true: the notices are drafts pending Legal (P-58: the operator is the founder as an individual until a company exists)',
    ]);
  });

  it('[R-SEC-060] fails while the operator or the privacy contact is a placeholder', () => {
    const r = productionProblems({
      ...READY,
      legal: { ...READY.legal, operator: legalConfig.operator, privacyContact: '  ' },
    });
    expect(r.legal).toEqual([
      'legal.operator is still a placeholder (P-58: Legal supplies the operator wording)',
      'legal.privacyContact is still a placeholder (P-58: Legal supplies the operator wording)',
    ]);
  });

  it('[R-SEC-060] fails without a university name from organization config', () => {
    const r = productionProblems({ ...READY, env: { VITE_API_MODE: 'http' } });
    expect(r.legal).toHaveLength(1);
    expect(r.legal[0]).toContain('VITE_UNIVERSITY_NAME');
  });
});

describe('R-SEC-060: the production gate on built files', () => {
  it('[R-SEC-060] fails the stand-in university name that CI used to fall back to', () => {
    const env = { VITE_API_MODE: 'http', VITE_UNIVERSITY_NAME: 'Example University' };
    expect(productionProblems({ ...READY, env }).legal).toHaveLength(1);
    expect(
      productionProblems({ ...READY, env: { ...env, VITE_UNIVERSITY_NAME: '  ' } }).legal,
    ).toHaveLength(1);
  });

  it('[R-SEC-060] fails a build made in mock mode', () => {
    const r = productionProblems({ ...READY, env: { ...READY.env, VITE_API_MODE: 'mock' } });
    expect(r.build).toEqual(['VITE_API_MODE is not http: this is not a production build']);
  });

  it.each(['mock-fcm-token', '__schedulerMock', 'isa@example.edu'])(
    '[R-SEC-060] fails a build that holds %s',
    (marker) => {
      const r = productionProblems({
        ...READY,
        files: { 'dist/assets/a.js': `x="${marker}"`, 'dist/assets/b.js': 'AIza-test-key' },
      });
      expect(r.build).toEqual([`dist/assets/a.js contains mock code (${marker})`]);
    },
  );

  it('[R-SEC-060] the mock window handles are caught by the one marker', () => {
    const files = {
      'dist/a.js': 'window.__schedulerMockAuth=1;window.__schedulerMock=2;"AIza-test-key"',
    };
    expect(productionProblems({ ...READY, files }).build).toHaveLength(1);
  });

  it('[R-SEC-060] the repository still holds placeholders and drafts, so a release is blocked', () => {
    const r = productionProblems({ ...READY, legal: legalConfig });
    expect(r.legal.length).toBeGreaterThanOrEqual(3);
  });
});

it.each([
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_TRIAL_TENANT_ID',
  'VITE_APPCHECK_SITE_KEY',
])(
  '[R-SEC-060] a real build fails while %s is missing (the stand-in sign-in would be used)',
  (key) => {
    const env = { ...READY.env, [key]: '' };
    const r = productionProblems({ ...READY, env });
    expect(r.build).toHaveLength(1);
    expect(r.build[0]).toContain('cannot sign anyone in');
  },
);

it('[R-SEC-060] a real build fails when the Firebase settings did not reach the built files', () => {
  const files = { 'dist/assets/index.js': 'console.log("clean build")' };
  const r = productionProblems({ ...READY, files });
  expect(r.build).toEqual([
    'the Firebase settings are not in the built files: this build cannot sign anyone in',
  ]);
});

it('[R-SEC-060] the http wiring uses the unconfigured sign-in through the one seam', () => {
  expect(createAuthSeam().auth).toHaveProperty('unconfigured', UNCONFIGURED_MARKER);
});
