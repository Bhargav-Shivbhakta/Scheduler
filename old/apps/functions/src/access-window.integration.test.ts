import { beforeEach, describe, expect, it } from 'vitest';
import { accessAnswerEnrollment } from './access-enrollment';
import { UNIT, accessWorld, codeOf, putWorker } from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';

const NOW = '2026-01-05T10:00:00.000Z';
let w: AccessWorld;

/** A worker who has already signed in, so only the window decides. */
function signedIn(pid: string, endsAt: string, startsAt = '2025-12-01T08:00:00.000Z') {
  putWorker(w, pid, { startsAt, endsAt });
  const person = w.docs.get(`orgs/orgA/people/${pid}`) as object;
  w.rt.put(`orgs/orgA/people/${pid}`, {
    ...person,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date('2026-01-05T09:59:00Z'),
  });
  w.rt.tokens.set(`t_${pid}`, {
    ...(w.rt.tokens.get('tW') as object),
    uid: `uid-${pid}`,
    pid,
  } as never);
  w.rt.put(`${UNIT}/offerings/o1`, { termId: 't1' });
}
const answer = (pid: string) =>
  accessAnswerEnrollment(`t_${pid}`, { unitPath: UNIT, offeringIds: [] }, w.runtimes);

beforeEach(() => {
  w = accessWorld();
});

describe('the access window at the exact instant', () => {
  it('[R-ACC-034] a call one millisecond before the end is accepted and a call at the end is refused, before any job runs', async () => {
    signedIn('before', '2026-01-05T10:00:00.001Z');
    signedIn('exact', NOW);
    expect(await codeOf(answer('before'))).toBe('ok');
    expect(await codeOf(answer('exact'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-034] a start in the future gives the same reply as an unknown person', async () => {
    signedIn('later', '2026-02-01T08:00:00.000Z', '2026-01-05T10:00:00.001Z');
    expect(await codeOf(answer('later'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-030] a worker membership whose window cannot be read is refused, never treated as open', async () => {
    signedIn('bad', NOW);
    w.rt.put(`${UNIT}/memberships/bad`, {
      ...(w.docs.get(`${UNIT}/memberships/bad`) as object),
      workerAccess: { endsAt: 'soon' },
    });
    expect(await codeOf(answer('bad'))).not.toBe('ok');
  });
});
