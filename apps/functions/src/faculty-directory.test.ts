import { expect, it } from 'vitest';
import { DIRECTORY_TTL_MS, createMemoryDirectory } from './faculty-directory';

const PAIR = { facultyId: '0012345', email: 'prof.one@campus.test' };

it('[R-IMP-011] matches registered IDs for the same organization only, keeping leading zeros', async () => {
  const d = createMemoryDirectory(() => 0);
  await d.register('o1', [PAIR]);
  expect([...(await d.emailsFor('o1', ['0012345', '12345']))]).toEqual([
    ['0012345', 'prof.one@campus.test'],
  ]);
  expect((await d.emailsFor('o2', ['0012345'])).size).toBe(0);
});

it('[R-IMP-011] forgets IDs after the time limit', async () => {
  let t = 0;
  const d = createMemoryDirectory(() => t);
  await d.register('o1', [PAIR]);
  t = DIRECTORY_TTL_MS - 1;
  expect((await d.emailsFor('o1', ['0012345'])).size).toBe(1);
  t = DIRECTORY_TTL_MS;
  expect((await d.emailsFor('o1', ['0012345'])).size).toBe(0);
  expect((await d.emailsFor('o1', ['0012345'])).size).toBe(0);
});

it('a second upload replaces an email and renews the time', async () => {
  let t = 0;
  const d = createMemoryDirectory(() => t);
  await d.register('o1', [PAIR]);
  t = DIRECTORY_TTL_MS - 1;
  await d.register('o1', [{ ...PAIR, email: 'new@campus.test' }]);
  t = DIRECTORY_TTL_MS + 5;
  expect((await d.emailsFor('o1', ['0012345'])).get('0012345')).toBe('new@campus.test');
});

it('works with the real clock by default', async () => {
  const d = createMemoryDirectory();
  await d.register('o1', [PAIR]);
  expect((await d.emailsFor('o1', ['0012345'])).size).toBe(1);
});
