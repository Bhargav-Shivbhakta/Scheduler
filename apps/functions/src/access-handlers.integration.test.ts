import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accessAddTemporary,
  accessEndEarly,
  accessExtend,
  accessReopen,
  accessSetTermEnd,
} from './access-handlers';
import { accessAnswerEnrollment } from './access-enrollment';
import { accessApplyTermEnd } from './access-term-apply';
import {
  UNIT,
  accessWorld,
  audits,
  codeOf,
  outbox,
  putWorker,
  releaseResult,
  releases,
} from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

const ADD = {
  unitPath: UNIT,
  email: 'Temp.One@a.test',
  startsOn: '2026-01-05',
  endsOn: '2026-01-08',
  gradingMinutesPerWeek: 600,
  hrHireConfirmed: true,
};
let w: AccessWorld;
beforeEach(() => {
  w = accessWorld();
});
const add = (over = {}, token = 'tC') => accessAddTemporary(token, { ...ADD, ...over }, w.runtimes);

describe('access.addTemporary', () => {
  it('[R-ACC-032] the coordinator adds a proctor; the audit entry has dates and the HR yes, never the email', async () => {
    const out = await add();
    expect(out.created).toBe(true);
    const [entry] = audits(w, 'access.temporaryAdded');
    expect(entry).toMatchObject({ after: { hrAttested: true, kind: 'temporary' } });
    expect(JSON.stringify([...w.docs].filter(([p]) => p.includes('/audit/')))).not.toMatch(
      /temp\.one/i,
    );
  });

  it('[R-ACC-032] a worker is refused, and the refusal is audited with its code only', async () => {
    expect(await codeOf(add({}, 'tW'))).toBe('NOT_AUTHORIZED');
    expect(audits(w, 'access.refused')).toEqual([
      expect.objectContaining({ after: { reason: 'NOT_AUTHORIZED', kind: 'add' } }),
    ]);
  });

  it('[R-ACC-037] a trial organization refuses it', async () => {
    w.rt.put('orgs/orgA', { ...(w.docs.get('orgs/orgA') as object), kind: 'trial' });
    expect(await codeOf(add())).toBe('NOT_AUTHORIZED');
  });

  it('[R-PRV-032] in a trial org add, extend and reopen are all refused in a trial org', async () => {
    w.rt.put('orgs/orgA', { ...(w.docs.get('orgs/orgA') as object), kind: 'trial' });
    const body = { unitPath: UNIT, personId: 'workerA', newEndsOn: '2026-05-21', reason: 'x' };
    for (const call of [
      add(),
      accessExtend('tC', body, w.runtimes),
      accessReopen('tC', body, w.runtimes),
    ]) {
      expect(await codeOf(call)).toBe('NOT_AUTHORIZED');
    }
  });

  it('[R-ACC-039] the server refuses an end after the current term, and an add when no term is current', async () => {
    expect(await codeOf(add({ endsOn: '2026-05-22' }))).toBe('END_AFTER_TERM');
    expect(await codeOf(add({ endsOn: '2026-05-21' }))).toBe('ok');
    w.rt.put('orgs/orgA/terms/t1', {
      name: 'Spring',
      startsOn: '2025-01-05',
      endsOn: '2025-05-21',
    });
    expect(await codeOf(add({ email: 'b@a.test' }))).toBe('END_AFTER_TERM');
  });
});

const body = (pid: string, over = {}) => ({
  unitPath: UNIT,
  personId: pid,
  newEndsOn: '2026-01-10',
  reason: 'more_exams',
  version: 1,
  ...over,
});

describe('access.extend and access.endEarly (1/2)', () => {
  it('[R-NOT-050] an extension tells the worker the new date, and a close end gets the 7-day notice at once', async () => {
    const { personId } = await add();
    await accessExtend('tC', body(personId), w.runtimes);
    expect(outbox(w, 'access_extended')).toHaveLength(1);
    expect(outbox(w, 'access_ending')).toHaveLength(1);
  });

  it('[R-ACC-039] an extension past the term is refused with END_AFTER_TERM and audited', async () => {
    const { personId } = await add();
    expect(
      await codeOf(accessExtend('tC', body(personId, { newEndsOn: '2026-05-22' }), w.runtimes)),
    ).toBe('END_AFTER_TERM');
    expect(audits(w, 'access.refused')).toHaveLength(1);
  });

  it('[R-ACC-033] ending early releases from the new end on and tells the worker how many shifts', async () => {
    const { personId } = await add({ endsOn: '2026-02-20' });
    await accessEndEarly(
      'tC',
      body(personId, { newEndsOn: '2026-02-01', reason: 'no_longer_needed' }),
      w.runtimes,
    );
    expect(releases[0]?.[4]).toEqual({ fromMs: Date.parse('2026-02-02T08:00:00.000Z') });
    expect(outbox(w, 'access_endedEarly')[0]?.[1]).toMatchObject({
      data: { unitId: 'u1', count: 2 },
    });
  });
});

describe('access.extend and access.endEarly (2/2)', () => {
  it('[R-ACC-033] when the release fails the worker still gets the new date, and the close releases the rest later', async () => {
    releaseResult.fail = true;
    const { personId } = await add({ endsOn: '2026-02-20' });
    await accessEndEarly(
      'tC',
      body(personId, { newEndsOn: '2026-02-01', reason: 'correction' }),
      w.runtimes,
    );
    expect(outbox(w, 'access_endedEarly')).toHaveLength(1);
    expect(outbox(w, 'access_endedEarly')[0]?.[1]).toMatchObject({ data: { count: 'pending' } });
    expect(outbox(w, 'access_extended')).toHaveLength(0);
  });
});

describe('term end and enrollment (1/2)', () => {
  it('[R-ACC-031] sets the term end (audited) and re-applies it a page at a time; a non-admin cannot', async () => {
    await accessSetTermEnd(
      'tC',
      { unitPath: UNIT, termId: 't1', endsOn: '2026-05-21' },
      w.runtimes,
    );
    expect(audits(w, 'access.termEndSet')).toHaveLength(1);
    putWorker(w, 'w9', {
      startsAt: '2026-01-01T08:00:00.000Z',
      endsAt: '2026-06-30T07:00:00.000Z',
      kind: 'term',
      termIds: ['t1'],
    });
    const page = await accessApplyTermEnd('tC', { unitPath: UNIT, termId: 't1' }, w.runtimes);
    expect(page).toMatchObject({ processed: 1, changed: 1, failed: 0, next: null });
    expect(releases).toHaveLength(1);
    expect(
      await codeOf(accessApplyTermEnd('tW', { unitPath: UNIT, termId: 't1' }, w.runtimes)),
    ).toBe('NOT_AUTHORIZED');
  });
});

describe('term end and enrollment (2/2)', () => {
  it('[R-ACC-037] the proctor answers the enrollment question once; only the yes matches are stored under the person', async () => {
    w.rt.put(`${UNIT}/offerings/o1`, { termId: 't1' });
    w.rt.put(`${UNIT}/offerings/o2`, { termId: 't1' });
    w.rt.put(`${UNIT}/offerings/o3`, { termId: 'other' });
    const { personId } = await add();
    const me = w.docs.get(`orgs/orgA/people/${personId}`) as object;
    const signedIn = {
      authUid: `uid-${personId}`,
      tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
      lastActiveAt: new Date('2026-01-05T09:59:00Z'),
    };
    w.rt.put(`orgs/orgA/people/${personId}`, { ...me, ...signedIn });
    w.rt.tokens.set('tT', {
      ...(w.rt.tokens.get('tW') as object),
      uid: `uid-${personId}`,
      pid: personId,
    } as never);
    const answer = (ids: string[]) =>
      accessAnswerEnrollment('tT', { unitPath: UNIT, offeringIds: ids }, w.runtimes);
    expect(await codeOf(answer(['o3']))).toBe('INVALID_INPUT');
    expect(await answer(['o1'])).toEqual({ termId: 't1', recorded: true });
    expect(w.docs.has(`orgs/orgA/people/${personId}/enrollments/o1`)).toBe(true);
    expect(w.docs.has(`orgs/orgA/people/${personId}/booking/t1`)).toBe(true);
    expect(await answer([])).toEqual({ termId: 't1', recorded: false });
    expect(
      await codeOf(accessAnswerEnrollment('tC', { unitPath: UNIT, offeringIds: [] }, w.runtimes)),
    ).toBe('NOT_AUTHORIZED');
  });
});
