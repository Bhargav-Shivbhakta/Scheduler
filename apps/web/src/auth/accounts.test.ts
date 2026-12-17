import { expect, it } from 'vitest';
import { accountFailure, createMockAuth, MOCK_ROSTERED_ACCOUNT } from './mock-auth';
import { SignInError } from './session';

const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => void values.set(k, v),
    removeItem: (k: string) => void values.delete(k),
  };
};

const signIn = (account: string) =>
  createMockAuth({ storage: memory(), account })
    .signIn()
    .then(
      () => 'signed in',
      (e: unknown) => e,
    );

it('[R-UX-043] P-44: an account on an active roster signs in', async () => {
  expect(accountFailure(MOCK_ROSTERED_ACCOUNT)).toBeUndefined();
  expect(await signIn(MOCK_ROSTERED_ACCOUNT)).not.toBeInstanceOf(Error);
});

it('[R-UX-043] P-44: every university account that is not on a roster gets exactly the same refusal', async () => {
  const a = await signIn('first.person@example.edu');
  const b = await signIn('someone.else@example.edu');
  expect(a).toBeInstanceOf(SignInError);
  expect(a).toMatchObject({ failure: 'NOT_ON_ROSTER', message: 'NOT_ON_ROSTER' });
  expect(b).toEqual(a);
  expect(JSON.stringify(a)).not.toContain('person');
  expect((a as Error).message).not.toContain('@');
});

it('[R-UX-043] P-44: a personal account is told to use the official university account, whatever its name', async () => {
  for (const account of ['sam@gmail.example', 'isa@example.edu.evil.example', 'plain']) {
    expect(await signIn(account), account).toMatchObject({ failure: 'WRONG_ACCOUNT' });
  }
  expect(accountFailure('ISA@EXAMPLE.EDU')).toBeUndefined();
});
