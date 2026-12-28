import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessAddTemporary, accessExtend, accessSetTermEnd } from './access-handlers';
import { accessAnswerEnrollment } from './access-enrollment';
import { accessApplyTermEnd } from './access-term-apply';
import { UNIT, accessWorld, codeOf, putWorker } from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';
import type { AccessRuntimes } from './access-handlers';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

let w: AccessWorld;
let reads: string[];
let rt: AccessRuntimes;
beforeEach(() => {
  w = accessWorld();
  reads = [];
  const spy = Object.fromEntries(
    Object.entries(w.runtimes.source).map(([k, f]) => [
      k,
      (...a: unknown[]) => {
        reads.push(k);
        return (f as (...x: unknown[]) => unknown)(...a);
      },
    ]),
  ) as unknown as AccessRuntimes['source'];
  rt = { ...w.runtimes, source: spy };
});

describe('org, unit, role before any read (T-77)', () => {
  const calls = {
    termEnd: () =>
      accessSetTermEnd('tB', { unitPath: UNIT, termId: 't1', endsOn: '2026-05-01' }, rt),
    apply: () => accessApplyTermEnd('tB', { unitPath: UNIT, termId: 't1' }, rt),
    enroll: () => accessAnswerEnrollment('tB', { unitPath: UNIT, offeringIds: [] }, rt),
    extend: () => accessExtend('tB', { unitPath: UNIT, personId: 'workerA' }, rt),
    add: () => accessAddTemporary('tB', { unitPath: UNIT, email: 'x@a.test' }, rt),
  };
  for (const [name, call] of Object.entries(calls))
    it(`[R-ACC-030] ${name}: a call from org B against an org A path is refused with no read and no data`, async () => {
      putWorker(w, 'p1', {
        startsAt: '2026-01-01T08:00:00.000Z',
        endsAt: '2026-06-01T08:00:00.000Z',
      });
      const err = (await call().then(
        () => null,
        (e: unknown) => e,
      )) as { code: string; message: string } | null;
      expect(err?.code).toBe('NOT_AUTHORIZED');
      expect(err?.message).toBe('You do not have access to this.');
      expect(reads).toEqual([]);
    });
});

const sign = (pid: string) => {
  const me = w.docs.get(`orgs/orgA/people/${pid}`) as object;
  w.rt.put(`orgs/orgA/people/${pid}`, {
    ...me,
    authUid: `uid-${pid}`,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date('2026-01-05T09:59:00Z'),
  });
  w.rt.tokens.set(`t-${pid}`, {
    ...(w.rt.tokens.get('tW') as object),
    uid: `uid-${pid}`,
    pid,
  } as never);
  return `t-${pid}`;
};

describe('enrollment question (T-77)', () => {
  const answer = (token: string, ids: string[]) =>
    accessAnswerEnrollment(token, { unitPath: UNIT, offeringIds: ids }, w.runtimes);

  it('[R-ACC-037] a regular ISA (term access) is refused: the answer is for temporary proctors only', async () => {
    w.rt.put(`${UNIT}/offerings/o1`, { termId: 't1' });
    putWorker(w, 'isa', {
      kind: 'term',
      termIds: ['t1'],
      startsAt: '2026-01-01T08:00:00.000Z',
      endsAt: '2026-06-01T08:00:00.000Z',
    });
    expect(await codeOf(answer(sign('isa'), ['o1']))).toBe('NOT_AUTHORIZED');
    expect(w.docs.has('orgs/orgA/people/isa/booking/t1')).toBe(false);
  });

  it('[R-ACC-037] a course added after the answer is asked again, and the first answer is kept', async () => {
    w.rt.put(`${UNIT}/offerings/o1`, { termId: 't1' });
    putWorker(w, 'tmp', {
      startsAt: '2026-01-01T08:00:00.000Z',
      endsAt: '2026-05-01T08:00:00.000Z',
    });
    const token = sign('tmp');
    expect(await answer(token, ['o1'])).toMatchObject({ recorded: true });
    expect(await answer(token, ['o1'])).toMatchObject({ recorded: false });
    w.rt.put(`${UNIT}/offerings/o2`, { termId: 't1' });
    expect(await answer(token, ['o2'])).toMatchObject({ recorded: true });
    const booking = w.docs.get('orgs/orgA/people/tmp/booking/t1') as {
      enrolledOfferingIds: string[];
    };
    expect([...booking.enrolledOfferingIds].sort()).toEqual(['o1', 'o2']);
  });
});
