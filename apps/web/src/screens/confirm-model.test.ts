import { expect, it } from 'vitest';
import { isInternalReturn } from '../app/return-to';
import { confirmTarget } from './confirm-model';

const PATH = 'orgs/o1/units/u1/offerings/off1';

it('[R-EXM-045] the confirm page takes a full offering path and a term, and nothing else', () => {
  expect(confirmTarget(`/confirm/${PATH}/t1`)).toEqual({ offeringPath: PATH, termId: 't1' });
  for (const bad of [
    '/confirm/off1/t1',
    `/confirm/${PATH}`,
    `/confirm/${PATH}/t1/extra`,
    `/confirm/orgs/o1/units/u1/events/e1/t1`,
    `/confirm/${PATH}/../t1`,
    `/confirm/${PATH}/t 1`,
    `/exams/${PATH}/t1`,
  ])
    expect(confirmTarget(bad), bad).toBeUndefined();
});

it('[R-UX-056] a signed-out visit to the confirm page comes back after sign-in, and only that long link', () => {
  expect(isInternalReturn(`#/confirm/${PATH}/t1`)).toBe(true);
  expect(isInternalReturn(`#/other/${PATH}/t1`)).toBe(false);
  expect(isInternalReturn(`#/confirm/${PATH}/t1?x=1`)).toBe(false);
  expect(isInternalReturn(`#/confirm/orgs/o1/units/u1/offerings/off1/${'a'.repeat(80)}`)).toBe(
    false,
  );
});
