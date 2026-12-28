import { beforeEach, expect, it } from 'vitest';
import { emailHmac } from './trial-email';
import { checkEmailSend, linkSendsPath, TENANT_SENDS_PATH } from './trial-link';
import { isTrialRefusal } from './trial-errors';
import type { World } from './testing.fakes';
import { ORG, PEPPER, TENANT, seedTester, trialWorld } from './trial-testing.fakes';

let w: World;
beforeEach(() => {
  w = trialWorld();
  seedTester(w, 'p1', 'tester.one@sdsu.edu');
});

const send = (email: unknown, extra: object = {}) =>
  w.run((d) =>
    checkEmailSend(
      { emailType: 'EMAIL_SIGN_IN', email, tenantId: TENANT, ...extra },
      { tx: d.tx, now: d.now, pepper: PEPPER, tenantId: TENANT },
    ),
  );
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e) ? { code: e.code, detail: e.detail, cap: e.tenantCap } : 'UNTYPED';
  }
  return 'OK';
};

it('[R-SEC-063] no email goes to an unlisted SDSU address, and two different unlisted accounts get the same answer', async () => {
  const a = await codeOf(send('stranger.a@sdsu.edu'));
  const b = await codeOf(send('stranger.b@sdsu.edu'));
  expect(a).toEqual({ code: 'NOT_ON_ROSTER', detail: undefined, cap: false });
  expect(b).toEqual(a);
  expect([...w.store.docs.keys()].filter((k) => k.startsWith('system/'))).toEqual([
    'system/platformOwners',
    'system/trialGate',
  ]);
});

it('[R-SEC-063] a listed address passes and the record holds the HMAC, never the address', async () => {
  expect(await codeOf(send('  Tester.One@SDSU.edu '))).toBe('OK');
  const key = linkSendsPath(ORG, emailHmac(PEPPER, 'tester.one@sdsu.edu'));
  expect(w.store.docs.has(key)).toBe(true);
  const everything = JSON.stringify([...w.store.docs].filter(([k]) => k.startsWith('system/')));
  expect(everything).not.toContain('tester.one');
});

it('[R-SEC-063] refuses subdomains, look-alikes, other types, other tenants and bad input with WRONG_ACCOUNT', async () => {
  for (const email of [
    'tester.one@mail.sdsu.edu',
    'tester.one@sdsu.edu.evil.test',
    'x@sdsu.edux',
    '',
    5,
    null,
    undefined,
  ])
    expect(await codeOf(send(email))).toMatchObject({ code: 'WRONG_ACCOUNT' });
  expect(await codeOf(send('tester.one@sdsu.edu', { emailType: 'PASSWORD_RESET' }))).toMatchObject({
    code: 'WRONG_ACCOUNT',
  });
  expect(await codeOf(send('tester.one@sdsu.edu', { tenantId: 'other' }))).toMatchObject({
    code: 'WRONG_ACCOUNT',
  });
  expect(w.store.docs.has(TENANT_SENDS_PATH)).toBe(false);
});

it('[R-SEC-063] a removed tester is no longer on the list', async () => {
  const key = `orgs/${ORG}/trialAllow/${emailHmac(PEPPER, 'tester.one@sdsu.edu')}`;
  w.store.seed(key, { pid: 'p1', active: false });
  expect(await codeOf(send('tester.one@sdsu.edu'))).toMatchObject({ code: 'NOT_ON_ROSTER' });
});

it('[R-SEC-064] the 4th link in 15 minutes is RATE_LIMITED with the minutes to wait, and the 16th minute works', async () => {
  for (let i = 0; i < 3; i++) expect(await codeOf(send('tester.one@sdsu.edu'))).toBe('OK');
  expect(await codeOf(send('tester.one@sdsu.edu'))).toEqual({
    code: 'RATE_LIMITED',
    detail: 15,
    cap: false,
  });
  w.tick(15 * 60_000);
  expect(await codeOf(send('tester.one@sdsu.edu'))).toBe('OK');
});

it('[R-SEC-064] the 11th link in a day is RATE_LIMITED', async () => {
  for (let i = 0; i < 10; i++) {
    expect(await codeOf(send('tester.one@sdsu.edu'))).toBe('OK');
    w.tick(16 * 60_000);
  }
  const out = await codeOf(send('tester.one@sdsu.edu'));
  expect(out).toMatchObject({ code: 'RATE_LIMITED', cap: false });
});

it('[R-SEC-064] the 51st link of the tenant in a day is RATE_LIMITED and flags the ops alert; unlisted tries never use up the cap', async () => {
  for (let i = 0; i < 100; i++) await codeOf(send(`stranger${i}@sdsu.edu`));
  w.store.seed(TENANT_SENDS_PATH, {
    sends: Array.from({ length: 50 }, (_, i) => Date.parse('2026-01-05T09:00:00Z') + i),
  });
  expect(await codeOf(send('tester.one@sdsu.edu'))).toMatchObject({
    code: 'RATE_LIMITED',
    cap: true,
  });
  w.tick(24 * 3_600_000);
  expect(await codeOf(send('tester.one@sdsu.edu'))).toBe('OK');
});
