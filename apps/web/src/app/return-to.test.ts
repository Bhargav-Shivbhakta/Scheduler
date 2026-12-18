import { beforeEach, expect, it } from 'vitest';
import { clearReturn, isInternalReturn, rememberReturn, takeReturn } from './return-to';

beforeEach(clearReturn);

it('[R-UX-056] keeps an internal hash path and gives it back once', () => {
  rememberReturn('#/notices/u1/e1');
  expect(takeReturn()).toBe('#/notices/u1/e1');
  expect(takeReturn()).toBeUndefined();
});

it('[R-UX-056] refuses anything that is not an internal hash path', () => {
  for (const bad of [
    'https://evil.example/x',
    '//evil.example',
    '#//evil.example',
    '#/a/../b',
    '#/a?x=1',
    '#/a b',
    'javascript:alert(1)',
    '#/exams',
    '#/',
    '#',
    '',
    `#/${'a'.repeat(200)}`,
    5,
    null,
    undefined,
  ]) {
    expect(isInternalReturn(bad), String(bad)).toBe(false);
    rememberReturn(bad);
    expect(takeReturn()).toBeUndefined();
  }
});

it('[R-UX-056] the last good place wins, and a bad one never replaces it', () => {
  rememberReturn('#/slots');
  rememberReturn('//evil.example');
  rememberReturn('#/notices/u1/e2');
  expect(takeReturn()).toBe('#/notices/u1/e2');
});

const CONFIRM = '#/confirm/orgs/o1/units/u1/offerings/off1/t1';

it('[R-UX-056] keeps the walk-in confirm link exactly, and refuses every crafted variant', () => {
  expect(isInternalReturn(CONFIRM)).toBe(true);
  for (const bad of [
    `${CONFIRM}\n`,
    `${CONFIRM}/extra`,
    '#/confirm/orgs/o1/units/u1/offerings/../t1',
    `${CONFIRM}?x=//evil.com`,
    '#/confirm/orgs/o1/units/u1/offerings/off1/%2F%2Fevil',
    '#/confirm/orgs/o1/units/u1/offerings/off\u0131/t1',
    '#/confirm/orgs/o1/units/u1/events/e1/t1',
    '#/confirm/orgs/o1/units/u1/offerings/off1',
    `${CONFIRM} `,
    `${CONFIRM}#x`,
  ])
    expect(isInternalReturn(bad), JSON.stringify(bad)).toBe(false);
});
