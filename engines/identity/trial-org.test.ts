import { describe, expect, it } from 'vitest';
import { normalizeSdsuEmail, emailHmac } from './trial-email';
import { addressWait, linkExpired } from './trial-link';
import {
  deletionNotice,
  refuseInTrial,
  requireTrialFeaturesOff,
  trialDatesValid,
} from './trial-org';
import { trialGateMissing } from './trial-gate';
import { trialOrgDoc } from './trial-testing.fakes';
import type { OrgDoc } from './types';

const DAY = 86_400_000;
const MIN = 60_000;
const org = (extra: object = {}) => trialOrgDoc(extra) as OrgDoc;

describe('trial dates', () => {
  const start = new Date('2026-01-01T00:00:00.000Z');
  it('[R-PRV-032] trialEndsAt is required and at most 120 days after the start and after the seed run', () => {
    expect(
      trialDatesValid(
        org({ trialStartsAt: start, trialEndsAt: new Date(start.getTime() + 120 * DAY) }),
        start,
      ),
    ).toBe(true);
    expect(
      trialDatesValid(
        org({ trialStartsAt: start, trialEndsAt: new Date(start.getTime() + 120 * DAY + MIN) }),
        start,
      ),
    ).toBe(false);
    expect(
      trialDatesValid(
        org({ trialStartsAt: start, trialEndsAt: new Date(start.getTime() + 100 * DAY) }),
        new Date(start.getTime() - 30 * DAY),
      ),
    ).toBe(false);
    expect(trialDatesValid(org({ trialStartsAt: start, trialEndsAt: undefined }), start)).toBe(
      false,
    );
    expect(
      trialDatesValid(org({ trialStartsAt: start, trialEndsAt: new Date('nope') }), start),
    ).toBe(false);
    expect(trialDatesValid(org({ trialStartsAt: start, trialEndsAt: start }), start)).toBe(false);
  });
});

describe('features that stay off in a trial', () => {
  it('[R-PRV-032] [R-IMP-030] every refused feature is NOT_AUTHORIZED in a trial org and open in any other org', () => {
    for (const what of [
      'imports',
      'surveys',
      'score',
      'overCap',
      'csvExport',
      'temporaryWorkers',
    ] as const) {
      expect(() => refuseInTrial(org(), what)).toThrow(/not available in a trial/);
      expect(() => refuseInTrial(org({ kind: 'standard' }), what)).not.toThrow();
    }
    expect(() => refuseInTrial(undefined, 'imports')).not.toThrow();
  });
  it('[R-PRV-032] surveys, the Score and over-20 requests may not be switched on in a trial org', () => {
    expect(() => requireTrialFeaturesOff(org())).not.toThrow();
    for (const key of ['surveysEnabled', 'scoreEnabled', 'overCapRequestsEnabled'])
      expect(() => requireTrialFeaturesOff(org({ [key]: true }))).toThrow();
    expect(() => requireTrialFeaturesOff(org({ surveysEnabled: undefined }))).toThrow();
  });
});

describe('trial gate items', () => {
  const now = new Date('2026-01-05T10:00:00.000Z');
  const gate = {
    purgeRehearsedAt: '2026-01-03',
    dataAccessLogsOnAt: '2026-01-03',
    ownerListSetAt: '2026-01-03',
  };
  it('[R-PRV-032] lists exactly the items that do not hold, and a placeholder operator never passes', () => {
    expect(trialGateMissing(org(), gate, now)).toEqual([]);
    expect(trialGateMissing(org({ privacyContact: '{PRIVACY_CONTACT}' }), gate, now)).toEqual([8]);
    expect(trialGateMissing(org({ operatorName: '  ' }), gate, now)).toEqual([8]);
    expect(trialGateMissing(org(), {}, now)).toEqual([5, 9]);
    const noOwners = { ...gate, ownerListSetAt: undefined };
    expect(trialGateMissing(org(), noOwners, now)).toEqual([9]);
    expect(trialGateMissing(org({ trialEndsAt: now }), gate, now)).toEqual([5]);
  });
});

describe('deletion notice', () => {
  const end = new Date('2027-03-31T07:00:00.000Z');
  it('[R-PRV-033] deletion banner when the provider is missing: from 14 days before the end; with a provider, the notice from 7 days', () => {
    const at = (days: number) => new Date(end.getTime() - days * DAY);
    expect(deletionNotice(end, at(15), false)).toBe('none');
    expect(deletionNotice(end, at(14), false)).toBe('banner');
    expect(deletionNotice(end, at(1), false)).toBe('banner');
    expect(deletionNotice(end, at(14), true)).toBe('none');
    expect(deletionNotice(end, at(7), true)).toBe('notice');
    expect(deletionNotice(end, at(8), true)).toBe('none');
  });
});

describe('email and link helpers', () => {
  it('[R-SEC-063] only exactly @sdsu.edu is accepted, after trimming and lowercasing', () => {
    expect(normalizeSdsuEmail('  A.B@SDSU.EDU ')).toBe('a.b@sdsu.edu');
    for (const bad of [
      'a@mail.sdsu.edu',
      'a@sdsu.edu.x',
      'a b@sdsu.edu',
      '@sdsu.edu',
      'a@@sdsu.edu',
      7,
      'a@sdsu.edu\n@evil.test',
      `${'a'.repeat(300)}@sdsu.edu`,
    ])
      expect(normalizeSdsuEmail(bad)).toBeUndefined();
  });
  it('[R-SEC-063] the HMAC needs a real pepper and never contains the address', () => {
    expect(() => emailHmac('short', 'a@sdsu.edu')).toThrow();
    expect(() => emailHmac(undefined, 'a@sdsu.edu')).toThrow();
    expect(emailHmac('x'.repeat(20), 'a@sdsu.edu')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('[R-SEC-064] a link is expired from exactly 60 minutes, and for a send in the future or an unreadable time', () => {
    const now = 1_000_000_000_000;
    expect(linkExpired(now - 60 * MIN + 1, now)).toBe(false);
    expect(linkExpired(now - 60 * MIN, now)).toBe(true);
    expect(linkExpired(now + 1, now)).toBe(true);
    expect(linkExpired(Number.NaN, now)).toBe(true);
  });
  it('[R-SEC-064] the address window counts 3 in 15 minutes and 10 in a day', () => {
    const now = 1_000_000_000_000;
    expect(addressWait([now - 14 * MIN, now - 10 * MIN, now - MIN], now)).toBe(1);
    expect(addressWait([now - 16 * MIN, now - 10 * MIN, now - MIN], now)).toBe(0);
    const ten = Array.from({ length: 10 }, (_, i) => now - (20 + i * 60) * MIN);
    expect(addressWait(ten, now)).toBeGreaterThan(0);
    expect(addressWait(ten.slice(1), now)).toBe(0);
  });
});
