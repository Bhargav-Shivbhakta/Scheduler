import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { closeExpiredWorker } from './access-close';
import { endEarly, extendAccess } from './access-manage';
import { reopenAccess } from './access-reopen';
import type { World } from './testing.fakes';
import {
  ADD,
  TERM,
  UNIT,
  accessWorld,
  admin,
  codeOf,
  errorOf,
  setClock,
  termAt,
} from './access.testing.fakes';
import type { MembershipDoc } from './types';

const END = '2026-03-02T08:00:00.000Z';
let w: World;
let pid: string;
let path: string;
const doc = () => w.store.get<MembershipDoc>(path);
const body = async (over = {}) => ({
  personId: pid,
  newEndsOn: '2026-03-04',
  reason: 'correction',
  version: (await doc())?.version,
  ...over,
});

beforeEach(async () => {
  w = accessWorld();
  const out = await w.run((d) => addTemporary(admin, UNIT, ADD, TERM, d));
  pid = out.value.personId;
  path = out.value.membershipPath;
});

describe('end early before the start', () => {
  it('[R-ACC-033] never stores an end at or before the start, and a later end still works', async () => {
    const future = { ...ADD, email: 'f@a.test', startsOn: '2026-02-10', endsOn: '2026-03-01' };
    const made = await w.run((d) => addTemporary(admin, UNIT, future, TERM, d));
    path = made.value.membershipPath;
    pid = made.value.personId;
    const early = (newEndsOn: string) => async () =>
      w.run(async (d) => endEarly(admin, UNIT, await body({ newEndsOn }), d));
    const e = await errorOf(early('2026-02-05')());
    expect(e).toMatchObject({ code: 'DATE_OUT_OF_RANGE' });
    expect(e.message).toBe('Choose an end date from today on, earlier than the current end date.');
    expect(await codeOf(early('2026-02-10')())).toBe('OK');
    expect((await doc())?.workerAccess?.endsAt).toBe('2026-02-11T08:00:00.000Z');
  });
});

describe('a person who is a host and a worker', () => {
  async function hostAndWorker() {
    w.store.seed(path, { ...(await doc()), roles: ['host', 'worker'] });
    setClock(w, END);
    await w.run((d) => closeExpiredWorker(UNIT, pid, d));
  }

  it('[R-ACC-033] reopen works after the worker role has closed and keeps the host role', async () => {
    await hostAndWorker();
    expect(await doc()).toMatchObject({ active: true, roles: ['host'] });
    const out = await w.run(async (d) => reopenAccess(admin, UNIT, await body(), TERM, d));
    expect(out.value.personId).toBe(pid);
    expect((await doc())?.roles).toEqual(expect.arrayContaining(['host', 'worker']));
  });

  it('[R-ACC-033] extend on a closed worker role is refused and points to reopen', async () => {
    await hostAndWorker();
    const e = await errorOf(w.run(async (d) => extendAccess(admin, UNIT, await body(), TERM, d)));
    expect(e).toMatchObject({
      code: 'INVALID_INPUT',
      message: 'That access has ended. Reopen it instead.',
    });
  });
});

describe("ceilings follow the person's own term", () => {
  it('[R-ACC-039] a temporary worker cannot be reopened after their term ended; the date is in the error', async () => {
    setClock(w, '2026-06-01T17:00:00.000Z');
    await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    const e = await w
      .run(async (d) =>
        reopenAccess(admin, UNIT, await body({ newEndsOn: '2026-06-10' }), termAt('2026-05-21'), d),
      )
      .catch((x: unknown) => x as { code: string; message: string; details?: unknown });
    expect(e).toMatchObject({
      code: 'END_AFTER_TERM',
      message: "Access can't go past the last day of the term, 2026-05-21.",
      details: { latest: '2026-05-21' },
    });
  });

  it("[R-ACC-039] with no term for the person's start, nothing can be extended", async () => {
    const e = await errorOf(
      w.run(async (d) => extendAccess(admin, UNIT, await body(), termAt(null), d)),
    );
    expect(e.message).toMatch(/no term set up/);
  });
});

async function termWorker(termIds: string[]) {
  const workerAccess = {
    startsAt: '2025-09-01T07:00:00.000Z',
    endsAt: '2025-12-19T08:00:00.000Z',
    kind: 'term',
    termIds,
    setBy: 'import',
    noticeSentFor: null,
  };
  w.store.seed(path, { ...(await doc()), workerAccess, version: 1 });
}
const ends: Record<string, string> = { fall: '2025-12-18', spring: '2026-05-21' };
const limit = {
  termEndOn: () => Promise.resolve(null),
  termEndById: (id: string) => Promise.resolve(ends[id] ?? null),
};
const ext = (newEndsOn: string) =>
  w.run(async (d) => extendAccess(admin, UNIT, await body({ newEndsOn, version: 1 }), limit, d));

describe('regular workers keep their own term ceiling', () => {
  it('[R-ACC-039] a Fall-only regular worker is extended only into the grace days of Fall, not into Spring', async () => {
    await termWorker(['fall']);
    expect(await codeOf(ext('2026-01-18'))).toBe('END_AFTER_TERM');
    const e = await errorOf(ext('2026-01-18'));
    expect(e.message).toBe(
      "Access can't go past 2026-01-17, the latest date allowed for this term.",
    );
    expect(await codeOf(ext('2026-01-17'))).toBe('OK');
  });

  it('[R-ACC-039] once the worker is on the Spring roster, the Spring end applies', async () => {
    await termWorker(['fall', 'spring']);
    expect(await codeOf(ext('2026-06-20'))).toBe('OK');
  });

  it('[R-ACC-039] the grace days are an org value that changes without a code change', async () => {
    await termWorker(['fall']);
    w.store.seed('orgs/orgA/policy/access', { graceDaysAfterTerm: 10 });
    expect(await codeOf(ext('2026-01-17'))).toBe('END_AFTER_TERM');
    expect(await codeOf(ext('2026-12-28'.replace('2026-12', '2025-12')))).toBe('OK');
  });
});

describe('nothing is deleted at expiry', () => {
  it('[R-ACC-036] hours, attendance, audit records, enrollment matches and summaries are all kept', async () => {
    const kept = [
      `orgs/orgA/people/${pid}/ledger/2026-W10`,
      `orgs/orgA/people/${pid}/booking/t1`,
      `orgs/orgA/people/${pid}/enrollments/o1`,
      `${UNIT}/events/e1/attendance/${pid}`,
      'orgs/orgA/audit/a1',
      `orgs/orgA/reports/summaries/${pid}_2026-W10`,
    ];
    for (const p of kept) w.store.seed(p, { keep: p });
    setClock(w, END);
    await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    for (const p of kept) expect(await w.store.get(p)).toEqual({ keep: p });
  });
});
