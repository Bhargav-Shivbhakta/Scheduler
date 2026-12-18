import { expect, it } from 'vitest';
import { confirmationPathOf } from './enrol-confirm';
import { confirmEnrolmentFor } from './enrol-confirm-for';
import { enrolmentStatusFor } from './enrol-status';
import { ctxOf, errorOf, makeWorld } from './testing.fakes';

const OFFERING = 'orgs/o1/units/u1/offerings/off1';
const MINE = confirmationPathOf('o1', 'w1', 'off1', 't1');
const day = (ms: number) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));

/** The term ended `daysAgo` calendar days before today, in the organization's zone. */
function world(daysAgo: number, pending = true) {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  w.store.seed(OFFERING, {
    termId: 't1',
    hostIds: ['h1'],
    pattern: [],
    locationId: 'r1',
    enrollment: 40,
    subject: 'CS',
    catalog: '210',
  });
  w.store.seed('orgs/o1/terms/t1', {
    startsOn: '2020-01-01',
    endsOn: day(w.clock - daysAgo * 86_400_000),
  });
  if (pending)
    w.store.seed('orgs/o1/units/u1/substitutions/e1_s1', {
      status: 'pending',
      eventId: 'e1',
      walkInPersonId: 'w1',
    });
  return w;
}
const confirm = (w: ReturnType<typeof world>) =>
  confirmEnrolmentFor(ctxOf('w1'), OFFERING, 't1', w.runtime);
const status = (w: ReturnType<typeof world>) =>
  enrolmentStatusFor(ctxOf('w1'), OFFERING, 't1', w.runtime);

it('[R-EXM-047] a term that ended within 24 hours still takes the yes when the caller has a pending walk-in request', async () => {
  const w = world(1);
  expect(await status(w)).toMatchObject({ course: 'CS 210', confirmed: false });
  expect(await confirm(w)).toEqual({ path: MINE, existing: false });
});

it('[R-EXM-047] a term that ended within 24 hours without a pending request is refused', async () => {
  const none = world(1, false);
  expect((await errorOf(confirm(none))).code).toBe('INVALID_INPUT');
  expect((await errorOf(status(none))).code).toBe('INVALID_INPUT');
  const decided = world(1);
  decided.store.seed('orgs/o1/units/u1/substitutions/e1_s1', {
    status: 'declined',
    eventId: 'e1',
    walkInPersonId: 'w1',
  });
  expect((await errorOf(confirm(decided))).code).toBe('INVALID_INPUT');
  const other = world(1);
  other.store.seed('orgs/o1/units/u1/substitutions/e1_s1', {
    status: 'pending',
    eventId: 'e9',
    walkInPersonId: 'w1',
  });
  expect((await errorOf(confirm(other))).code).toBe('INVALID_INPUT');
  expect(none.store.at(MINE)).toBeUndefined();
});

it('[R-EXM-047] a term that ended more than 24 hours ago is refused even with a pending request, and a term not yet started too', async () => {
  const old = world(2);
  expect((await errorOf(confirm(old))).code).toBe('INVALID_INPUT');
  expect((await errorOf(status(old))).code).toBe('INVALID_INPUT');
  const later = world(1);
  later.store.seed('orgs/o1/terms/t1', { startsOn: '2098-01-01', endsOn: '2099-01-01' });
  expect((await errorOf(confirm(later))).code).toBe('INVALID_INPUT');
  later.store.seed('orgs/o1/terms/t1', { startsOn: 5, endsOn: 6 });
  expect((await errorOf(confirm(later))).code).toBe('INVALID_INPUT');
  expect(old.store.at(MINE)).toBeUndefined();
});
