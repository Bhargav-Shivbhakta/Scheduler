import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { auditsOf, codeOf, trialRuntime, UNIT } from './trial-handlers.fakes';
import { trialAddClass } from './trial-handlers';

let rt: MemoryRuntime;
const audits = (action: string) => auditsOf(rt, action);

beforeEach(() => {
  rt = trialRuntime();
});
const body = {
  unitPath: UNIT,
  courseCode: 'CS 160',
  title: 'Software Engineering',
  termId: 't1',
};
it('[R-EXM-040] a host adds a class they host, a unit admin names a host, and each is audited', async () => {
  const mine = await trialAddClass('tProf', body, rt);
  expect(rt.docs.get(mine.offeringPath)).toMatchObject({
    hostIds: ['prof'],
    subject: 'CS',
    catalog: '160',
    enrollment: 0,
    termId: 't1',
  });
  const named = await trialAddClass(
    'tCoord',
    { ...body, courseCode: 'MATH110', hostId: 'prof' },
    rt,
  );
  expect(rt.docs.get(named.offeringPath)).toMatchObject({
    hostIds: ['prof'],
    subject: 'MATH',
    catalog: '110',
  });
  expect(audits('trial.addClass')).toHaveLength(2);
});

it('[R-EXM-040] a worker, another org, a non-trial org, a host naming a host, and a non-host as host are refused', async () => {
  expect(await codeOf(trialAddClass('tIsa', body, rt))).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await codeOf(trialAddClass('tProf', { ...body, hostId: 'coord' }, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  expect(await codeOf(trialAddClass('tCoord', { ...body, hostId: 'isa' }, rt))).toBe(
    'invalid-argument:INVALID_INPUT',
  );
  expect(await codeOf(trialAddClass('tA', { ...body, unitPath: 'orgs/orgA/units/u1' }, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  expect(
    await codeOf(trialAddClass('tProf', { ...body, unitPath: 'orgs/orgA/units/u1' }, rt)),
  ).toBe('invalid-argument:INVALID_INPUT');
  expect(audits('trial.addClass')).toHaveLength(0);
});

it('[R-EXM-040] bad codes, titles and terms are refused, and a unit holds at most 50 classes', async () => {
  for (const bad of [
    { courseCode: 'cs160' },
    { courseCode: 'COMPUTER 1' },
    { title: '' },
    { title: 'x'.repeat(81) },
    { title: '<b>x</b>' },
    { termId: 'nope' },
    { termId: '../x' },
  ])
    expect(await codeOf(trialAddClass('tProf', { ...body, ...bad }, rt))).toBe(
      'invalid-argument:INVALID_INPUT',
    );
  for (let i = 0; i < 50; i++) await trialAddClass('tProf', body, rt);
  expect(await codeOf(trialAddClass('tProf', body, rt))).toBe('invalid-argument:INVALID_INPUT');
});

it('[R-EXM-040] a class title with a long number or the word student is refused (L17-10)', async () => {
  for (const title of ['Section 123456789', 'Student roster', 'CS for ssn holders'])
    expect(await codeOf(trialAddClass('tProf', { ...body, title }, rt))).toBe(
      'invalid-argument:INVALID_INPUT',
    );
  expect(await codeOf(trialAddClass('tProf', { ...body, title: 'Intro to CS 2' }, rt))).toBe('ok');
});
