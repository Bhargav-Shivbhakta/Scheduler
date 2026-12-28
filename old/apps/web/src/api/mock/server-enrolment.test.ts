import { expect, it } from 'vitest';
import { make } from './test-kit';

const OFFERING = 'orgs/o1/units/u1/offerings/off1';

it('[R-EXM-045] enrolment.confirm saves the yes once and says existing on a repeat', async () => {
  const server = make();
  expect(await server.call('enrolment.confirm', { offeringPath: OFFERING, termId: 't1' })).toEqual({
    existing: false,
  });
  expect(await server.call('enrolment.confirm', { offeringPath: OFFERING, termId: 't1' })).toEqual({
    existing: true,
  });
});

it('[R-EXM-045] enrolment.confirm refuses another department and a path that is not an offering', async () => {
  const server = make();
  await expect(
    server.call('enrolment.confirm', {
      offeringPath: 'orgs/o1/units/u9/offerings/off1',
      termId: 't1',
    }),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  for (const bad of [
    { offeringPath: 'off1', termId: 't1' },
    { offeringPath: OFFERING, termId: '' },
  ])
    await expect(server.call('enrolment.confirm', bad)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
});

it('[R-EXM-046] enrolment.status names the course and follows the confirm; same refusals as the confirm', async () => {
  const server = make();
  const input = { offeringPath: OFFERING, termId: 't1' };
  expect(await server.call('enrolment.status', input)).toMatchObject({
    course: 'CS 210',
    confirmed: false,
  });
  await server.call('enrolment.confirm', input);
  expect(await server.call('enrolment.status', input)).toMatchObject({ confirmed: true });
  await expect(
    server.call('enrolment.status', { offeringPath: 'orgs/o1/units/u9/offerings/o', termId: 't1' }),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  await expect(
    server.call('enrolment.status', { offeringPath: 'off1', termId: 't1' }),
  ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
});
