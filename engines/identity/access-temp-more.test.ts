import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { extendAccess, endEarly } from './access-manage';
import { reopenAccess } from './access-reopen';
import { orgDoc, T0, type World } from './testing.fakes';
import {
  ADD,
  UNIT,
  accessWorld,
  admin,
  codeOf,
  errorOf,
  setClock,
  TERM,
} from './access.testing.fakes';
import type { Ctx } from './types';

let w: World;
const add = (input: unknown, ctx: Ctx = admin) =>
  w.run((d) => addTemporary(ctx, UNIT, input, TERM, d));

beforeEach(() => {
  w = accessWorld();
});

describe('addTemporary (6/8)', () => {
  it('[R-ACC-032] "today" is the org zone date, not the device or UTC date', async () => {
    // 2026-01-06T06:00Z is still 2026-01-05 (22:00) in Los Angeles.
    setClock(w, '2026-01-06T06:00:00.000Z');
    expect(await codeOf(add({ ...ADD, email: 'f@a.test', startsOn: '2026-01-05' }))).toBe('OK');
    expect(await codeOf(add({ ...ADD, email: 'g@a.test', startsOn: '2026-01-04' }))).toBe(
      'DATE_OUT_OF_RANGE',
    );
  });

  it('[R-ACC-032] is idempotent on the email: the same dates return the same membership, other dates conflict', async () => {
    const first = await add(ADD);
    const again = await add(ADD);
    expect(again.value).toMatchObject({ created: false, personId: first.value.personId });
    expect(again.audit).toEqual([]);
    expect(again.events).toEqual([]);
    expect(await codeOf(add({ ...ADD, endsOn: '2026-03-02' }))).toBe('ALREADY_A_WORKER');
  });

  it('[R-ACC-032] allows 50 adds a day per coordinator and refuses the 51st with the fixed sentence', async () => {
    for (let i = 0; i < 50; i++) await add({ ...ADD, email: `t${i}@a.test` });
    const e = await errorOf(add({ ...ADD, email: 'last@a.test' }));
    expect(e).toEqual({
      code: 'RATE_LIMITED',
      message: "You've added the most people allowed for today. Try again tomorrow.",
    });
    // the next org-zone day starts the count again; a repeat of an earlier add never counts
    setClock(w, '2026-01-06T09:00:00.000Z');
    expect(await codeOf(add({ ...ADD, email: 'last@a.test', startsOn: '2026-01-06' }))).toBe('OK');
  });
});

describe('addTemporary (7/8)', () => {
  it('[R-ACC-037] a trial organization refuses add, extend, end early and reopen with NOT_AUTHORIZED', async () => {
    w.store.seed(
      'orgs/orgA',
      orgDoc('tenant-a', 'saml.alpha', { allowedEmailDomains: ['a.test'], kind: 'trial' }),
    );
    const call = { personId: 'pw1', newEndsOn: '2026-12-01', reason: 'correction', version: 0 };
    expect(await codeOf(add(ADD))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(w.run((d) => extendAccess(admin, UNIT, call, TERM, d)))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(w.run((d) => endEarly(admin, UNIT, call, d)))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(w.run((d) => reopenAccess(admin, UNIT, call, TERM, d)))).toBe(
      'NOT_AUTHORIZED',
    );
  });
});

describe('addTemporary (8/8)', () => {
  it('[R-ACC-032] adds the worker role to a person who already holds only host in this unit', async () => {
    w.store.seed(`${UNIT}/memberships/ph`, {
      orgId: 'orgA',
      personId: 'ph',
      roles: ['host'],
      active: true,
      createdAt: T0,
      updatedAt: T0,
      updatedBy: 's',
    });
    w.store.seed('orgs/orgA/people/ph', {
      emailLower: 'host@a.test',
      displayName: 'H',
      samlSubject: null,
      authUid: null,
      status: 'active',
      orgAdmin: false,
      tokensValidAfter: new Date(T0),
      lastActiveAt: null,
      createdAt: T0,
      updatedAt: T0,
      updatedBy: 's',
    });
    w.store.seed('orgs/orgA/emailIndex/host@a.test', { pid: 'ph' });
    const out = await add({ ...ADD, email: 'host@a.test' });
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed']);
    expect(out.events[0]?.payload).toMatchObject({
      roles: ['host', 'worker'],
      previousRoles: ['host'],
    });
  });
});
