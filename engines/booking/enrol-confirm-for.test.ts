import { expect, it } from 'vitest';
import { confirmationPathOf, ENROL_TEXT_VERSION } from './enrol-confirm';
import { confirmEnrolmentFor } from './enrol-confirm-for';
import { ctxOf, errorOf, makeWorld, trailDocs } from './testing.fakes';

const OFFERING = 'orgs/o1/units/u1/offerings/off1';
const TERM = 'orgs/o1/terms/t1';
const MINE = confirmationPathOf('o1', 'w1', 'off1', 't1');

function world() {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  w.store.seed(TERM, { startsOn: '2020-01-01', endsOn: '2099-01-01' });
  return w;
}
const confirm = (w: ReturnType<typeof world>, over: Partial<Record<string, unknown>> = {}) =>
  confirmEnrolmentFor(
    over['ctx'] ?? ctxOf('w1'),
    (over['offering'] as string) ?? OFFERING,
    over['term'] ?? 't1',
    w.runtime,
  );

it('[R-EXM-045] a worker gives their own yes for an offering and term; the document is the claim path’s', async () => {
  const w = world();
  expect(await confirm(w)).toEqual({ path: MINE, existing: false });
  expect(w.store.at(MINE)).toMatchObject({
    offeringId: 'off1',
    termId: 't1',
    textVersion: ENROL_TEXT_VERSION,
    category: 'enrolmentConfirmation',
  });
  expect(
    trailDocs(w.store).audit.filter((a) => a['action'] === 'enrolment.confirmed'),
  ).toHaveLength(1);
});

it('[R-EXM-045] a repeat returns the first, writes nothing and adds no audit entry', async () => {
  const w = world();
  await confirm(w);
  const before = w.store.at(MINE);
  expect(await confirm(w)).toEqual({ path: MINE, existing: true });
  expect(w.store.at(MINE)).toEqual(before);
  expect(
    trailDocs(w.store).audit.filter((a) => a['action'] === 'enrolment.confirmed'),
  ).toHaveLength(1);
});

it('[R-EXM-045] a wrong unit, another organization and a person who is not a worker are refused', async () => {
  const w = world();
  const elsewhere = { orgId: 'o1', pid: 'w1', oa: false, units: { u9: ['worker'] } };
  const other = { orgId: 'o2', pid: 'w1', oa: false, units: { u1: ['worker'] } };
  for (const ctx of [elsewhere, other, ctxOf('h1', 'host')])
    expect((await errorOf(confirm(w, { ctx }))).code).toBe('NOT_AUTHORIZED');
  expect(w.store.at(MINE)).toBeUndefined();
});

it('[R-EXM-045] a path that is not a full offering path, or an offering or term that does not fit, is refused', async () => {
  const w = world();
  for (const offering of ['off1', 'orgs/o1/units/u1/events/e1', 'orgs/o1/units/u1/offerings/x/y'])
    expect((await errorOf(confirm(w, { offering }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(confirm(w, { offering: 5 as never }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(confirm(w, { term: 5 }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(confirm(w, { term: 't2' }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(confirm(w, { offering: `${OFFERING}9` }))).code).toBe('INVALID_INPUT');
  expect(w.store.at(MINE)).toBeUndefined();
});

it('[R-EXM-045] only the current term counts: missing, ended, not started and unreadable terms are refused', async () => {
  const w = world();
  const terms = [
    undefined,
    { startsOn: '2020-01-01', endsOn: '2021-01-01' },
    { startsOn: '2098-01-01', endsOn: '2099-01-01' },
    { startsOn: 5, endsOn: '2099-01-01' },
  ];
  for (const t of terms) {
    w.store.seed(TERM, t as never);
    expect((await errorOf(confirm(w))).code).toBe('INVALID_INPUT');
  }
  w.store.seed(TERM, { startsOn: '2020-01-01', endsOn: '2099-01-01' });
  w.store.docs.delete('orgs/o1/public/profile');
  expect((await errorOf(confirm(w))).code).toBe('INVALID_INPUT');
  expect(w.store.at(MINE)).toBeUndefined();
});
