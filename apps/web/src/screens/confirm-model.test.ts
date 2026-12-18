import { expect, it } from 'vitest';
import { isInternalReturn } from '../app/return-to';
import { S } from '../copy';
import { confirmTarget, failureText, pageWords } from './confirm-model';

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

it('[R-EXM-046] the page names the course the server gave, in the title and in every state', () => {
  for (const [confirmed, answered] of [
    [false, undefined],
    [true, undefined],
    [false, 'saved'],
  ] as const) {
    const w = pageWords('CS 210', confirmed, answered);
    expect(w.title).toBe("Confirm you're not enrolled in CS 210 this semester");
    expect(w.text).toContain('CS 210');
  }
  expect(pageWords('CS 210', false, undefined).asking).toBe(true);
  expect(pageWords('CS 210', true, undefined).asking).toBe(false);
  expect(pageWords('CS 210', false, 'saved').asking).toBe(false);
});

it('[R-EXM-046] the done and already states never present hours or approval as certain', () => {
  for (const text of [
    pageWords('CS 210', false, 'saved').text,
    pageWords('CS 210', true, undefined).text,
  ])
    expect(text).not.toMatch(/\b(hours?|credited|approved|will be|counted|paid)\b/i);
  expect(pageWords('CS 210', false, 'saved').text).toContain('can now decide');
});

it('[R-EXM-046] a link the server refuses says "not valid"; any other failure keeps its sentence', () => {
  expect(failureText('INVALID_INPUT', 'x')).toBe(S.enrolPage.bad);
  expect(failureText('NOT_AUTHORIZED', 'x')).toBe(S.enrolPage.bad);
  expect(failureText('NETWORK', 'You are offline.')).toBe('You are offline.');
});
