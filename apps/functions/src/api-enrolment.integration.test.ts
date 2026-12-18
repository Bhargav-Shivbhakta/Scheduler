import { expect, it } from 'vitest';
import { enrolmentConfirm } from './api-enrolment';
import { makeApi } from './api-world.fakes';

const MINE = 'orgs/o1/people/w1/enrolmentConfirmations/off1__t1';
const OFFERING = 'orgs/o1/units/u1/offerings/off1';
const body = (over: Record<string, unknown> = {}) => ({
  offeringPath: OFFERING,
  termId: 't1',
  ...over,
});
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { code: string }).code;
  }
  return 'none';
};
function setup() {
  const w = makeApi();
  w.store.docs.delete(MINE);
  w.store.seed('orgs/o1/terms/t1', { startsOn: '2020-01-01', endsOn: '2099-01-01' });
  return w;
}

it('[R-EXM-045] enrolment.confirm stores the claim path’s document, once, and a repeat says existing', async () => {
  const w = setup();
  expect(await enrolmentConfirm('t', body(), w.rt)).toEqual({ existing: false });
  expect(w.store.at(MINE)).toMatchObject({ offeringId: 'off1', termId: 't1' });
  expect(await enrolmentConfirm('t', body(), w.rt)).toEqual({ existing: true });
});

it('[R-EXM-045] a wrong unit, another organization and a non-worker are refused', async () => {
  const w = setup();
  w.ctx = { orgId: 'o1', pid: 'w1', oa: false, units: { u9: ['worker'] } };
  expect(await code(enrolmentConfirm('t', body(), w.rt))).toBe('NOT_AUTHORIZED');
  w.ctx = { orgId: 'o2', pid: 'w1', oa: false, units: { u1: ['worker'] } };
  expect(await code(enrolmentConfirm('t', body(), w.rt))).toBe('NOT_AUTHORIZED');
  w.as('h1', 'host');
  expect(await code(enrolmentConfirm('t', body(), w.rt))).toBe('NOT_AUTHORIZED');
  expect(w.store.at(MINE)).toBeUndefined();
});

it('[R-ACC-038] a records-only session cannot give the yes, even holding every unit role', async () => {
  const w = setup();
  w.ctx = {
    orgId: 'o1',
    pid: 'w1',
    oa: false,
    units: { u1: ['worker', 'host', 'unit_admin'] },
    recordsOnly: true,
  };
  expect(await code(enrolmentConfirm('t', body(), w.rt))).toBe('NOT_AUTHORIZED');
  expect(w.store.at(MINE)).toBeUndefined();
});

it('[R-EXM-045] only exactly the two fields are accepted, and a bad path or term is INVALID_INPUT', async () => {
  const w = setup();
  for (const bad of [{}, body({ extra: 1 }), body({ offeringPath: 'off1' }), body({ termId: 7 })])
    expect(await code(enrolmentConfirm('t', bad, w.rt))).toBe('INVALID_INPUT');
  expect(await code(enrolmentConfirm('t', body({ termId: 't2' }), w.rt))).toBe('INVALID_INPUT');
  expect(w.store.at(MINE)).toBeUndefined();
});
