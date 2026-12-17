import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { closeExpiredWorker } from './access-close';
import { extendAccess } from './access-manage';
import { reopenAccess } from './access-reopen';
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
} from './access.testing.fakes';
import type { MembershipDoc, PersonDoc } from './types';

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

async function closeIt() {
  setClock(w, '2026-03-03T09:00:00.000Z');
  await w.run((d) => closeExpiredWorker(UNIT, pid, d));
}

describe('reopenAccess (1/2)', () => {
  it('[R-ACC-033] [R-ACC-036] restores the role with a new window, brings the person back and keeps released slots released', async () => {
    await closeIt();
    expect((await w.store.get<PersonDoc>(`orgs/orgA/people/${pid}`))?.status).toBe('removed');
    const out = await w.run((d) =>
      reopenAccess(
        admin,
        UNIT,
        call({ version: 1, newEndsOn: '2026-05-01', reason: 'term_extended' }),
        TERM,
        d,
      ),
    );
    const m = await doc();
    expect(m).toMatchObject({ active: true, roles: ['worker'], version: 2 });
    expect(m?.endReason).toBeUndefined();
    expect(m?.workerAccess).toMatchObject({
      startsAt: '2026-03-03T09:00:00.000Z',
      endsAt: '2026-05-02T07:00:00.000Z',
    });
    expect((await w.store.get<PersonDoc>(`orgs/orgA/people/${pid}`))?.status).toBe('active');
    expect(out.events[0]?.payload).toMatchObject({
      roles: ['worker'],
      previousRoles: [],
      active: true,
    });
    expect(out.audit[0]?.action).toBe('access.reopened');
  });
});

describe('reopenAccess (2/2)', () => {
  it('[R-ACC-033] refuses to reopen access that is still open, and a date past the end of the term', async () => {
    expect(await codeOf(w.run((d) => reopenAccess(admin, UNIT, call(), TERM, d)))).toBe(
      'ALREADY_A_WORKER',
    );
    await closeIt();
    expect(
      await codeOf(
        w.run((d) => reopenAccess(admin, UNIT, call({ newEndsOn: '2026-05-22' }), TERM, d)),
      ),
    ).toBe('END_AFTER_TERM');
    expect(
      await codeOf(
        w.run((d) => reopenAccess(admin, UNIT, call({ newEndsOn: '2026-02-01' }), TERM, d)),
      ),
    ).toBe('DATE_OUT_OF_RANGE');
  });

  it('[R-ACC-033] a stale version conflicts, so two coordinators cannot both win', async () => {
    await closeIt();
    await w.run((d) => reopenAccess(admin, UNIT, call({ newEndsOn: '2026-05-01' }), TERM, d));
    const e = await errorOf(
      w.run((d) => reopenAccess(admin, UNIT, call({ newEndsOn: '2026-05-02' }), TERM, d)),
    );
    expect(e.code).toBe('VERSION_CONFLICT');
  });
});

it('[R-ACC-033] only a worker membership of this unit can be changed', async () => {
  expect(
    await codeOf(w.run((d) => extendAccess(admin, UNIT, call({ personId: 'pu1' }), TERM, d))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(w.run((d) => extendAccess(admin, UNIT, call({ personId: 'nobody' }), TERM, d))),
  ).toBe('INVALID_INPUT');
  void T0;
});
