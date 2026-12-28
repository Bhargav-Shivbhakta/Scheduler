import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { closeExpiredWorker } from './access-close';
import { beforeSignIn, type SignInEvent } from './signin';
import { resolveSession } from './session';
import { AUTH_TIME, orgDoc, person, type World } from './testing.fakes';
import { ADD, UNIT, accessWorld, admin, errorOf, setClock, TERM } from './access.testing.fakes';
import type { MembershipDoc } from './types';

let w: World;
let pid: string;
let path: string;
const END = '2026-03-02T08:00:00.000Z';
const DAY = 86_400_000;
const later = (ms: number) => new Date(Date.parse(END) + ms).toISOString();

const event = (over: Partial<SignInEvent> = {}): SignInEvent => ({
  tenantId: 'tenant-a',
  authUid: 'uid-temp',
  signInProviderId: 'saml.alpha',
  providers: [{ providerId: 'saml.alpha', uid: 'nameid-t' }],
  attributes: { eduPersonPrincipalName: 'temp.one@alpha.test' },
  email: ADD.email,
  ...over,
});
const tokenAt = (authTime = AUTH_TIME) => ({
  uid: 'uid-temp',
  authTime,
  orgId: 'orgA',
  pid,
  tenantId: 'tenant-a',
});

beforeEach(async () => {
  w = accessWorld();
  // long sessions, so only the access window decides in these tests
  w.store.seed(
    'orgs/orgA',
    orgDoc('tenant-a', 'saml.alpha', {
      allowedEmailDomains: ['a.test'],
      sessionIdleHours: 100_000,
      sessionMaxDays: 3650,
    }),
  );
  setClock(w, '2026-01-06T09:00:00.000Z');
  const out = await w.run((d) =>
    addTemporary(admin, UNIT, { ...ADD, startsOn: '2026-01-10' }, TERM, d),
  );
  pid = out.value.personId;
  path = out.value.membershipPath;
});

describe('worker role outside its window', () => {
  it('[R-ACC-034] before the start, sign-in is the same refusal as for an unknown account', async () => {
    const pending = await errorOf(w.run((d) => beforeSignIn(event(), d)));
    const unknown = await errorOf(
      w.run((d) =>
        beforeSignIn(
          event({ email: 'ghost@a.test', attributes: { eduPersonPrincipalName: 'g@alpha.test' } }),
          d,
        ),
      ),
    );
    expect(pending).toEqual(unknown);
    expect(pending.code).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-034] from the start it signs in, and one millisecond before the end it still does', async () => {
    setClock(w, '2026-01-10T08:00:00.000Z');
    const open = await w.run((d) => beforeSignIn(event(), d));
    expect(open.claims.u).toEqual({ u1: 4 });
    setClock(w, END);
    w.tick(-1);
    expect((await w.run((d) => beforeSignIn(event(), d))).claims.u).toEqual({ u1: 4 });
  });

  it('[R-ACC-034] at the end instant the session has no worker role, before any job has run', async () => {
    setClock(w, '2026-01-10T08:00:00.000Z');
    await w.run((d) => beforeSignIn(event(), d));
    w.auth.issue('t', tokenAt(Date.parse('2026-01-10T08:00:00.000Z') / 1000));
    setClock(w, END);
    w.tick(-1);
    expect((await resolveSession('t', w.deps)).units).toEqual({ u1: ['worker'] });
    w.tick(1);
    const ended = await resolveSession('t', w.deps);
    expect(ended.units).toEqual({});
    expect((await w.store.get<MembershipDoc>(path))?.active).toBe(true);
  });
});

async function ended() {
  setClock(w, '2026-01-10T08:00:00.000Z');
  await w.run((d) => beforeSignIn(event(), d));
  setClock(w, END);
  await w.run((d) => closeExpiredWorker(UNIT, pid, d));
}

describe('records-only view after the end (1/2)', () => {
  it('[R-ACC-038] day 29: signs in to the records-only view with no unit roles', async () => {
    await ended();
    setClock(w, later(29 * DAY));
    const out = await w.run((d) => beforeSignIn(event(), d));
    expect(out.claims).toEqual({ orgId: 'orgA', pid, oa: false, u: {} });
    w.auth.issue('r', tokenAt(Date.parse(later(29 * DAY)) / 1000));
    expect(await resolveSession('r', w.deps)).toEqual({
      orgId: 'orgA',
      pid,
      oa: false,
      units: {},
      recordsOnly: true,
    });
  });

  it('[R-ACC-038] day 31: the not-registered refusal, the same as an unknown account', async () => {
    await ended();
    setClock(w, later(31 * DAY));
    const gone = await errorOf(w.run((d) => beforeSignIn(event(), d)));
    const unknown = await errorOf(
      w.run((d) =>
        beforeSignIn(
          event({ email: 'ghost@a.test', attributes: { eduPersonPrincipalName: 'g@alpha.test' } }),
          d,
        ),
      ),
    );
    expect(gone).toEqual(unknown);
  });
});

describe('records-only view after the end (2/2)', () => {
  it('[R-ACC-038] the records-only sign-in is audited, and the entry holds no email', async () => {
    await ended();
    setClock(w, later(29 * DAY));
    const out = await w.run((d) => beforeSignIn(event(), d));
    const entry = out.audit.find((a) => a.action === 'identity.recordsOnlySignIn');
    expect(entry).toMatchObject({ actorId: pid, after: { kind: 'records_only' } });
    expect(JSON.stringify(entry)).not.toMatch(/@/);
  });

  it('[R-ACC-038] a person with another open membership is not records-only and keeps that role', async () => {
    await ended();
    setClock(w, later(5 * DAY));
    person(w, 'orgA', pid, ADD.email, { authUid: 'uid-temp', status: 'active' });
    w.store.seed(`orgs/orgA/units/u2/memberships/${pid}`, {
      orgId: 'orgA',
      personId: pid,
      roles: ['host'],
      active: true,
      createdAt: '',
      updatedAt: '',
      updatedBy: 's',
    });
    const out = await w.run((d) => beforeSignIn(event(), d));
    expect(out.claims.u).toEqual({ u2: 2 });
    w.auth.issue('r', tokenAt(Date.parse(later(5 * DAY)) / 1000));
    const ctx = await resolveSession('r', w.deps);
    expect(ctx.recordsOnly).toBeUndefined();
    expect(ctx.units).toEqual({ u2: ['host'] });
  });

  it('[R-ACC-038] a roster removal gives no records-only view', async () => {
    await ended();
    const m = await w.store.get<MembershipDoc>(path);
    const { endReason: _e, ...rest } = m as MembershipDoc;
    void _e;
    w.store.seed(path, rest);
    setClock(w, later(DAY));
    expect((await errorOf(w.run((d) => beforeSignIn(event(), d)))).code).toBe('NOT_AUTHORIZED');
  });
});
