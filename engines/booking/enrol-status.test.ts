import { expect, it } from 'vitest';
import { confirmEnrolmentFor } from './enrol-confirm-for';
import { confirmationPathOf } from './enrol-confirm';
import { enrolmentStatusFor } from './enrol-status';
import { ctxOf, errorOf, makeWorld } from './testing.fakes';

const OFFERING = 'orgs/o1/units/u1/offerings/off1';
const MINE = confirmationPathOf('o1', 'w1', 'off1', 't1');
const NAMED = {
  termId: 't1',
  hostIds: ['h1'],
  pattern: [],
  locationId: 'r1',
  enrollment: 40,
  subject: 'CS',
  catalog: '210',
};
const OPEN_TERM = { startsOn: '2020-01-01', endsOn: '2099-01-01' };

function world() {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  w.store.seed(OFFERING, NAMED);
  w.store.seed('orgs/o1/terms/t1', { ...OPEN_TERM, name: 'Spring 2027' });
  return w;
}
type W = ReturnType<typeof world>;
const status = (w: W, ctx: unknown = ctxOf('w1'), off = OFFERING, term: unknown = 't1') =>
  enrolmentStatusFor(ctx, off, term, w.runtime);
const reads = (w: W) =>
  w.store.paths('orgs/o1/audit/').filter((p) => JSON.stringify(w.store.at(p)).includes('"read"'));

it('[R-EXM-046] status names the course and term and says whether the yes is on file', async () => {
  const w = world();
  expect(await status(w)).toEqual({ course: 'CS 210', termLabel: 'Spring 2027', confirmed: false });
  await confirmEnrolmentFor(ctxOf('w1'), OFFERING, 't1', w.runtime);
  expect(await status(w)).toMatchObject({ confirmed: true });
});

it('[R-EXM-046] status falls back to the term ID when the term has no name, and logs one self read each time', async () => {
  const w = world();
  w.store.seed('orgs/o1/terms/t1', OPEN_TERM);
  expect(await status(w)).toMatchObject({ termLabel: 't1' });
  await status(w);
  const logged = reads(w).map((p) => JSON.stringify(w.store.at(p)));
  expect(logged).toHaveLength(2);
  expect(logged[0]).toContain('self');
  expect(logged[0]).toContain('enrolmentConfirmation');
});

it('[R-EXM-046] status has the same checks as the confirm: wrong unit, other organization, non-worker', async () => {
  const w = world();
  const elsewhere = { orgId: 'o1', pid: 'w1', oa: false, units: { u9: ['worker'] } };
  const other = { orgId: 'o2', pid: 'w1', oa: false, units: { u1: ['worker'] } };
  for (const ctx of [elsewhere, other, ctxOf('h1', 'host')])
    expect((await errorOf(status(w, ctx))).code).toBe('NOT_AUTHORIZED');
  expect(reads(w)).toHaveLength(0);
});

it('[R-EXM-046] status refuses a bad path, a wrong term, a term that is not current and an offering with no course', async () => {
  const w = world();
  for (const off of ['off1', 'orgs/o1/units/u1/events/e1'])
    expect((await errorOf(status(w, ctxOf('w1'), off))).code).toBe('INVALID_INPUT');
  expect((await errorOf(status(w, ctxOf('w1'), OFFERING, 5))).code).toBe('INVALID_INPUT');
  expect((await errorOf(status(w, ctxOf('w1'), OFFERING, 't2'))).code).toBe('INVALID_INPUT');
  w.store.seed('orgs/o1/terms/t1', { startsOn: '2020-01-01', endsOn: '2021-01-01' });
  expect((await errorOf(status(w))).code).toBe('INVALID_INPUT');
  w.store.seed('orgs/o1/terms/t1', OPEN_TERM);
  w.store.seed(OFFERING, { ...NAMED, subject: undefined, catalog: undefined });
  expect((await errorOf(status(w))).code).toBe('RECORD_INVALID');
  expect(reads(w)).toHaveLength(0);
});
