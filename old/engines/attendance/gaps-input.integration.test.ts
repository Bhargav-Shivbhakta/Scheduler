import { expect, it } from 'vitest';
import { confirmNotRun } from './confirm-not-run';
import { buildCheckin } from './docs';
import { hostConfirm } from './host-confirm';
import { contestLate, decideLate } from './late-contest';
import { parseSubstitution } from './substitution';
import { unconfirm } from './undo';
import { walkInCandidates } from './walk-in-search';
import { readWindow } from './window-read';
import { requestSubstitute } from './walk-in-request';
import { decideSubstitution } from './walk-in-decide';
import { parseEventPath } from './paths';
import {
  END,
  EVENT_PATH,
  MIN,
  START,
  UNIT_PATH,
  checkinOf,
  codeOf,
  ctxOf,
  makeWorld,
} from './testing.fakes';
import { SUB, host, request, world } from './testing.walkin.fakes';
import type { Ctx } from '../identity';

const nobody: Ctx = { orgId: 'o1', pid: 'x', oa: false, units: {} };
const HOUR = 60 * MIN;

it('[R-CHK-034] the people list must hold 1 to 40 ids in a list', async () => {
  const w = makeWorld();
  const call = (people: unknown) =>
    confirmNotRun(ctxOf('h1', 'host'), EVENT_PATH, people, 'present', 'device_problem', w.deps);
  expect(await codeOf(call('w1'))).toBe('INVALID_INPUT');
  expect(await codeOf(call([]))).toBe('INVALID_INPUT');
  expect(await codeOf(call(Array.from({ length: 41 }, (_, i) => `p${i}`)))).toBe('INVALID_INPUT');
});

it('[R-CHK-034] a host cannot say "not here" about themself, for another host\'s event, or after 24 hours', async () => {
  const w = makeWorld();
  w.clock = END + HOUR;
  const say = (who: Ctx, people: string[]) =>
    confirmNotRun(who, EVENT_PATH, people, 'not_here', 'device_problem', w.deps);
  expect(await codeOf(say(ctxOf('h1', 'host'), ['h1']))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(say(ctxOf('h2', 'host'), ['w1']))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(say(nobody, ['w1']))).toBe('NOT_AUTHORIZED');
  w.clock = END + 30 * HOUR;
  expect(await codeOf(say(ctxOf('h1', 'host'), ['w1']))).toBe('WINDOW_CLOSED');
});

it('[R-CHK-022] a rebuilt record keeps an open late request and a cleared late', () => {
  const ref = parseEventPath(EVENT_PATH);
  const base = buildCheckin(ref, 'w1', ['h1'], '2027-03-10T18:00:00.000Z', undefined, {});
  const had = {
    ...base,
    lateContest: { reasonCode: 'other', requestedAt: base.updatedAt },
    lateCleared: true,
  } as unknown as Parameters<typeof buildCheckin>[4];
  const again = buildCheckin(ref, 'w1', ['h1'], base.updatedAt, had, {});
  expect(again).toMatchObject({ lateCleared: true, lateContest: { reasonCode: 'other' } });
});

it('[R-CHK-039] while a walk-in waits for a decision, Mark present for that worker is refused', async () => {
  const w = world();
  await request(w);
  const code = await codeOf(hostConfirm(host, EVENT_PATH, ['w1'], 'device_problem', w.deps));
  expect(code).toBe('SUBSTITUTION_EXISTS');
});

it('[R-CHK-041] a missing record, a record under the wrong key and a wrong organization are refused', async () => {
  const w = makeWorld();
  const ask = (path: string) => contestLate(ctxOf('w1'), path, 'other', w.deps);
  const decide = (path: string) => decideLate(ctxOf('a1', 'unit_admin'), path, 'upheld', w.deps);
  expect(await codeOf(ask(checkinOf('w1')))).toBe('NOT_CONTESTABLE');
  expect(await codeOf(decide(checkinOf('w1')))).toBe('NOT_CONTESTABLE');
  const other = hostConfirm(host, EVENT_PATH, ['w2'], 'device_problem', w.deps);
  await other;
  w.store.seed(checkinOf('w1'), w.store.at(checkinOf('w2')) as object);
  expect(await codeOf(ask(checkinOf('w1')))).toBe('RECORD_INVALID');
  expect(await codeOf(ask(`orgs/o2/units/u1/checkins/e1_w1`))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(decide(`orgs/o2/units/u1/checkins/e1_w1`))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-039] a corrupt walk-in record is a bad record', () => {
  expect(() => parseSubstitution({ status: 'pending' })).toThrow();
});

it('[R-CHK-036] a person with no role in the unit cannot undo or read the window', async () => {
  const w = makeWorld();
  expect(await codeOf(unconfirm(nobody, checkinOf('w1'), w.deps))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(readWindow(nobody, EVENT_PATH, w.deps))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-039] walk-in decisions: a path outside the unit, a missing record and a reason that does not fit', async () => {
  const w = world();
  await request(w);
  const admin = ctxOf('a1', 'unit_admin');
  w.store.seed(`${UNIT_PATH}/substitutions/bad id`, w.store.at(SUB) as object);
  const go = (path: string, d: string, reason: string) =>
    decideSubstitution(admin, path, d, true, reason, w.deps);
  expect(await codeOf(go(`${UNIT_PATH}/substitutions/bad id`, 'approve', 'approve_covered'))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(go(`${UNIT_PATH}/substitutions/none`, 'approve', 'approve_covered'))).toBe(
    'NOT_CONTESTABLE',
  );
  expect(await codeOf(go(SUB, 'approve', 'decline_other'))).toBe('INVALID_INPUT');
});

it('[R-CHK-039] a walk-in request must be an object', async () => {
  const w = world();
  for (const bad of ['x', null, ['a']])
    expect(await codeOf(requestSubstitute(host, bad, w.deps))).toBe('INVALID_INPUT');
});

const directory = { find: () => Promise.resolve([]) };
const search = (w: ReturnType<typeof world>, q: unknown) =>
  walkInCandidates(host, EVENT_PATH, q, { ...w.deps, directory } as never);

it('[R-CHK-038] a search needs text, finding nobody discloses nobody, and it waits for check-in to open', async () => {
  const w = world();
  expect(await codeOf(search(w, 42))).toBe('INVALID_INPUT');
  expect(await search(w, 'zz')).toEqual([]);
  w.clock = START - 20 * MIN;
  expect(await codeOf(search(w, 'zz'))).toBe('CHECKIN_NOT_OPEN');
});
