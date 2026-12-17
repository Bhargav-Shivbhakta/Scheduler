import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { T0, type World } from './testing.fakes';
import {
  ADD,
  UNIT,
  accessWorld,
  admin,
  codeOf,
  errorOf,
  setClock,
  TERM,
  termAt,
} from './access.testing.fakes';
import type { Ctx, MembershipDoc } from './types';

let w: World;
const add = (input: unknown, ctx: Ctx = admin) =>
  w.run((d) => addTemporary(ctx, UNIT, input, TERM, d));

beforeEach(() => {
  w = accessWorld();
});

describe('addTemporary (1/8)', () => {
  it('[R-ACC-032] creates the person and a temporary worker membership with the exact window', async () => {
    const out = await add(ADD);
    expect(out.value.created).toBe(true);
    const m = await w.store.get<MembershipDoc>(out.value.membershipPath);
    expect(m).toMatchObject({
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 600,
      version: 1,
      workerAccess: {
        kind: 'temporary',
        setBy: 'coordinator',
        termIds: [],
        noticeSentFor: null,
        startsAt: T0,
        endsAt: '2026-03-02T08:00:00.000Z',
      },
    });
    const person = await w.store.findOne<{ displayName: string }>(
      'orgs/orgA/people',
      'emailLower',
      ADD.email,
    );
    expect(person?.id).toBe(out.value.personId);
  });

  it('[R-ACC-032] a future start begins at 00:00 org time on that date', async () => {
    const out = await add({ ...ADD, startsOn: '2026-01-20' });
    const m = await w.store.get<MembershipDoc>(out.value.membershipPath);
    expect(m?.workerAccess?.startsAt).toBe('2026-01-20T08:00:00.000Z');
  });
});

describe('addTemporary (2/8)', () => {
  it('[R-ACC-037] audits the dates and the unit, the yes of the HR attestation, and never the email', async () => {
    const out = await add(ADD);
    expect(out.audit).toHaveLength(1);
    expect(out.audit[0]).toMatchObject({
      action: 'access.temporaryAdded',
      after: { kind: 'temporary', unitId: 'u1', hrAttested: true },
    });
    expect(JSON.stringify(out.audit)).not.toContain('temp.one');
    expect(out.events.map((e) => e.type)).toEqual(['person.added', 'membership.changed']);
    expect(out.events[1]?.payload).toMatchObject({ roles: ['worker'], previousRoles: [] });
  });

  it.each([
    ['a host', { ...admin, units: { u1: ['host'] as const } }],
    ['a worker', { ...admin, units: { u1: ['worker'] as const } }],
    ['an organization admin', { ...admin, oa: true, units: {} }],
    ['another unit admin', { ...admin, units: { u2: ['unit_admin'] as const } }],
    ['another organization', { ...admin, orgId: 'orgB' }],
  ])('[R-ACC-032] refuses %s with NOT_AUTHORIZED', async (_n, ctx) => {
    expect(await codeOf(add(ADD, ctx as Ctx))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-032] a wrong domain gets the same answer for an existing and a new person (checklist 46)', async () => {
    const known = await errorOf(add({ ...ADD, email: 'worker1@other.test' }));
    const fresh = await errorOf(add({ ...ADD, email: 'nobody@other.test' }));
    expect(known).toEqual(fresh);
    expect(known.code).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
    expect(known.message).toBe("Use the person's @sdsu.edu email address.");
  });

  it('[R-ACC-032] lowercases the email and takes only allowed domains', async () => {
    const out = await add({ ...ADD, email: ' Temp.Two@A.test ' });
    const person = await w.store.findOne('orgs/orgA/people', 'emailLower', 'temp.two@a.test');
    expect(person?.id).toBe(out.value.personId);
    expect(await codeOf(add({ ...ADD, email: 'not-an-email' }))).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
  });
});

describe('addTemporary (3/8)', () => {
  it('[R-ACC-032] refuses an email that already holds an open worker membership, with the fixed sentence', async () => {
    const e = await errorOf(add({ ...ADD, email: 'worker1@a.test' }));
    expect(e).toEqual({
      code: 'ALREADY_A_WORKER',
      message: 'This person already has access in this unit.',
    });
  });

  it('[R-ACC-032] refuses a missing grading value and a missing or false HR attestation', async () => {
    const { gradingMinutesPerWeek: _g, ...noGrading } = ADD;
    void _g;
    expect(await codeOf(add(noGrading))).toBe('INVALID_INPUT');
    expect(await codeOf(add({ ...ADD, gradingMinutesPerWeek: 5000 }))).toBe('INVALID_INPUT');
    expect(await codeOf(add({ ...ADD, gradingMinutesPerWeek: 0 }))).toBe('OK');
    const { hrHireConfirmed: _h, ...noHr } = ADD;
    void _h;
    expect(await codeOf(add({ ...noHr, email: 'b@a.test' }))).toBe('INVALID_INPUT');
    expect(await codeOf(add({ ...ADD, email: 'c@a.test', hrHireConfirmed: false }))).toBe(
      'INVALID_INPUT',
    );
  });

  it('[R-ACC-037] takes no HR detail: an extra field is refused', async () => {
    for (const extra of ['hireDate', 'jobCode', 'payRate', 'employeeId', 'visaStatus']) {
      expect(await codeOf(add({ ...ADD, email: 'd@a.test', [extra]: 'x' }))).toBe('INVALID_INPUT');
    }
  });
});

describe('addTemporary (4/8)', () => {
  it('[R-ACC-032] refuses dates out of range with the fixed sentence', async () => {
    const e = await errorOf(add({ ...ADD, endsOn: '2025-12-31' }));
    expect(e.code).toBe('DATE_OUT_OF_RANGE');
    expect(e.message).toBe(
      'Choose a start date between today and 90 days from now, and an end date on or after the start date.',
    );
    expect(await codeOf(add({ ...ADD, startsOn: '2026-01-04' }))).toBe('DATE_OUT_OF_RANGE');
    expect(await codeOf(add({ ...ADD, startsOn: '2026-04-06', endsOn: '2026-04-30' }))).toBe(
      'DATE_OUT_OF_RANGE',
    );
    expect(await codeOf(add({ ...ADD, startsOn: 'tomorrow' }))).toBe('INVALID_INPUT');
  });

  it('[R-ACC-039] an end after the current term gives END_AFTER_TERM; the last day itself is allowed', async () => {
    const e = await errorOf(add({ ...ADD, endsOn: '2026-05-22' }));
    expect(e).toMatchObject({
      code: 'END_AFTER_TERM',
      message: "Access can't go past the last day of the term, 2026-05-21.",
    });
    expect(await codeOf(add({ ...ADD, email: 'e@a.test', endsOn: '2026-05-21' }))).toBe('OK');
    expect(await codeOf(add({ ...ADD, email: 'f@a.test', endsOn: '2027-01-05' }))).toBe(
      'END_AFTER_TERM',
    );
  });

  it('[R-ACC-039] with no current term nothing can be added', async () => {
    const out = w.run((d) => addTemporary(admin, UNIT, ADD, termAt(null), d));
    expect(await codeOf(out)).toBe('END_AFTER_TERM');
  });
});

describe('addTemporary (5/8)', () => {
  it("[R-ACC-039] a temporary worker added on the term's last day gets that one day, closing at 23:59 org time", async () => {
    setClock(w, '2026-05-21T17:00:00.000Z');
    const day = { ...ADD, email: 'last@a.test', startsOn: '2026-05-21', endsOn: '2026-05-21' };
    const out = await w.run((d) => addTemporary(admin, UNIT, day, TERM, d));
    const m = await w.store.get<MembershipDoc>(out.value.membershipPath);
    expect(m?.workerAccess).toMatchObject({
      startsAt: '2026-05-21T17:00:00.000Z',
      endsAt: '2026-05-22T07:00:00.000Z',
    });
    expect(await codeOf(add({ ...day, email: 'late@a.test', endsOn: '2026-05-22' }))).toBe(
      'END_AFTER_TERM',
    );
  });

  it.each([
    ['spring forward (23 hours)', '2027-03-14', '2027-03-15T07:00:00.000Z'],
    ['fall back (25 hours)', '2027-11-07', '2027-11-08T08:00:00.000Z'],
  ])(
    '[R-ACC-039] a term that ends on the %s day closes at 23:59 org time and refuses the next day',
    async (_n, last, endsAt) => {
      setClock(w, `${last}T00:30:00.000Z`);
      const limit = termAt(last);
      const body = { ...ADD, startsOn: last, endsOn: last };
      const out = await w.run((d) => addTemporary(admin, UNIT, body, limit, d));
      const m = await w.store.get<MembershipDoc>(out.value.membershipPath);
      expect(m?.workerAccess?.endsAt).toBe(endsAt);
      const next = new Date(Date.parse(`${last}T12:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);
      const later = w.run((d) =>
        addTemporary(admin, UNIT, { ...body, email: 'z@a.test', endsOn: next }, limit, d),
      );
      expect(await codeOf(later)).toBe('END_AFTER_TERM');
    },
  );
});
