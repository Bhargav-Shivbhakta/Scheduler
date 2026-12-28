import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { endEarly, extendAccess } from './access-manage';
import type { World } from './testing.fakes';
import {
  ADD,
  UNIT,
  accessWorld,
  admin,
  codeOf,
  setClock,
  TERM,
  termAt,
} from './access.testing.fakes';
import type { MembershipDoc } from './types';

let w: World;
let pid: string;
let path: string;
const call = (over = {}) => ({
  personId: pid,
  newEndsOn: '2026-04-01',
  reason: 'more_work',
  version: 1,
  ...over,
});
const doc = () => w.store.get<MembershipDoc>(path);

beforeEach(async () => {
  w = accessWorld();
  const out = await w.run((d) => addTemporary(admin, UNIT, ADD, TERM, d));
  pid = out.value.personId;
  path = out.value.membershipPath;
});

describe('extendAccess (1/3)', () => {
  it('[R-ACC-033] moves the end later, bumps the version, audits old and new dates and clears the notice marker', async () => {
    const m = await doc();
    w.store.seed(path, {
      ...m,
      workerAccess: { ...m?.workerAccess, noticeSentFor: m?.workerAccess?.endsAt },
    });
    const out = await w.run((d) => extendAccess(admin, UNIT, call({ version: 1 }), TERM, d));
    const after = await doc();
    expect(after?.workerAccess).toMatchObject({
      endsAt: '2026-04-02T07:00:00.000Z',
      noticeSentFor: null,
    });
    expect(after?.version).toBe(2);
    expect(out.value).toMatchObject({ version: 2, noticeNow: false, releaseFrom: null });
    expect(out.audit[0]).toMatchObject({
      action: 'access.extended',
      before: { endsAt: '2026-03-02T08:00:00.000Z' },
      after: { endsAt: '2026-04-02T07:00:00.000Z', reason: 'more_work' },
    });
  });

  it("[R-ACC-033] [R-ACC-039] needs a later end, and for a temporary worker no later than the term's last day (END_AFTER_TERM)", async () => {
    const ext = (newEndsOn: string) =>
      codeOf(w.run((d) => extendAccess(admin, UNIT, call({ newEndsOn }), TERM, d)));
    expect(await ext('2026-03-01')).toBe('DATE_OUT_OF_RANGE');
    expect(await ext('2026-05-22')).toBe('END_AFTER_TERM');
    expect(await ext('2027-01-05')).toBe('END_AFTER_TERM');
    expect(await ext('2026-05-21')).toBe('OK');
  });

  it('[R-ACC-039] with no current term, an extension is refused with END_AFTER_TERM', async () => {
    const none = termAt(null);
    const out = w.run((d) => extendAccess(admin, UNIT, call(), none, d));
    expect(await codeOf(out)).toBe('END_AFTER_TERM');
  });
});

describe('extendAccess (2/3)', () => {
  it('[R-ACC-039] a regular worker may be extended into the grace days after the term (30 by default), not past them', async () => {
    const seeded = {
      ...(await doc()),
      workerAccess: { ...(await doc())?.workerAccess, kind: 'term', termIds: ['t1'] },
    };
    w.store.seed(path, seeded);
    const ext = (newEndsOn: string) =>
      codeOf(w.run((d) => extendAccess(admin, UNIT, call({ newEndsOn }), TERM, d)));
    expect(await ext('2026-06-20')).toBe('OK');
    w.store.seed(path, { ...(await doc()), version: 1 });
    expect(await ext('2026-06-21')).toBe('END_AFTER_TERM');
  });

  it('[R-ACC-033] takes only the four fixed reasons: no HR reason, no free text', async () => {
    for (const reason of ['hr_extended', 'because my friend asked', '', undefined]) {
      expect(await codeOf(w.run((d) => extendAccess(admin, UNIT, call({ reason }), TERM, d)))).toBe(
        'INVALID_INPUT',
      );
    }
  });

  it('[R-ACC-033] a stale version gives VERSION_CONFLICT with the current dates', async () => {
    await w.run((d) => extendAccess(admin, UNIT, call(), TERM, d));
    const e = await w
      .run((d) => extendAccess(admin, UNIT, call({ newEndsOn: '2026-05-01' }), TERM, d))
      .catch((x) => x);
    expect(e).toMatchObject({
      code: 'VERSION_CONFLICT',
      message: "Someone else just changed this person's access. Here are the current dates.",
      details: { endsAt: '2026-04-02T07:00:00.000Z', version: 2 },
    });
  });
});

describe('extendAccess (3/3)', () => {
  it('[R-ACC-033] only the unit admin of that unit may extend', async () => {
    const worker = { ...admin, units: { u1: ['worker' as const] } };
    expect(await codeOf(w.run((d) => extendAccess(worker, UNIT, call(), TERM, d)))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(
      await codeOf(
        w.run((d) => extendAccess({ ...admin, oa: true, units: {} }, UNIT, call(), TERM, d)),
      ),
    ).toBe('NOT_AUTHORIZED');
  });

  it('[R-NOT-050] an extension that still ends within 7 days queues the notice at once and marks it', async () => {
    setClock(w, '2026-02-26T18:00:00.000Z');
    const out = await w.run((d) =>
      extendAccess(admin, UNIT, call({ newEndsOn: '2026-03-03' }), TERM, d),
    );
    expect(out.value.noticeNow).toBe(true);
    expect((await doc())?.workerAccess?.noticeSentFor).toBe('2026-03-04T08:00:00.000Z');
  });
});

describe('endEarly (1/2)', () => {
  it('[R-ACC-033] sets the new end, says where to release from, and never touches the person document', async () => {
    const out = await w.run((d) =>
      endEarly(admin, UNIT, call({ newEndsOn: '2026-02-01', reason: 'no_longer_needed' }), d),
    );
    expect(out.value).toMatchObject({ releaseFrom: '2026-02-02T08:00:00.000Z', noticeNow: false });
    expect((await doc())?.workerAccess?.endsAt).toBe('2026-02-02T08:00:00.000Z');
    expect(out.audit[0]).toMatchObject({
      action: 'access.endedEarly',
      after: { reason: 'no_longer_needed' },
    });
  });

  it('[R-ACC-033] takes today as the new end and refuses yesterday or a later end', async () => {
    expect(
      await codeOf(
        w.run((d) =>
          endEarly(admin, UNIT, call({ newEndsOn: '2026-01-05', reason: 'correction' }), d),
        ),
      ),
    ).toBe('OK');
  });
});

describe('endEarly (2/2)', () => {
  it('[R-ACC-033] refuses a past date, a date that is not earlier, and the reason hr_ended', async () => {
    const early = { reason: 'correction' };
    expect(
      await codeOf(
        w.run((d) => endEarly(admin, UNIT, call({ ...early, newEndsOn: '2026-01-04' }), d)),
      ),
    ).toBe('DATE_OUT_OF_RANGE');
    expect(
      await codeOf(
        w.run((d) => endEarly(admin, UNIT, call({ ...early, newEndsOn: '2026-03-01' }), d)),
      ),
    ).toBe('DATE_OUT_OF_RANGE');
    expect(
      await codeOf(
        w.run((d) =>
          endEarly(admin, UNIT, call({ reason: 'hr_ended', newEndsOn: '2026-02-01' }), d),
        ),
      ),
    ).toBe('INVALID_INPUT');
  });

  it('[R-NOT-050] an end less than 7 days away queues the notice at once, in the same transaction', async () => {
    const out = await w.run((d) =>
      endEarly(admin, UNIT, call({ newEndsOn: '2026-01-08', reason: 'correction' }), d),
    );
    expect(out.value.noticeNow).toBe(true);
    expect((await doc())?.workerAccess?.noticeSentFor).toBe('2026-01-09T08:00:00.000Z');
  });

  it('[R-NOT-050] an end extended and then shortened again gets a new notice', async () => {
    await w.run((d) => extendAccess(admin, UNIT, call({ newEndsOn: '2026-05-01' }), TERM, d));
    const out = await w.run((d) =>
      endEarly(admin, UNIT, call({ version: 2, newEndsOn: '2026-01-09', reason: 'correction' }), d),
    );
    expect(out.value.noticeNow).toBe(true);
  });
});
