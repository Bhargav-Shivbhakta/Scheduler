import { expect, type Page } from '@playwright/test';
import { S } from './helpers';

export type Role = 'coordinator' | 'coordinator2' | 'multi' | 'orgadmin' | 'owner' | 'professor';

/** Signs in through the mock university sign-in as a kind of person, and waits for the app frame. */
export async function openAs(
  page: Page,
  role: Role,
  hash: string,
  extra = '',
  kind: 'live' | 'demo' | 'trial' = 'live',
): Promise<void> {
  const params = [`mockRole=${role}`, `mockKind=${kind}`, extra].filter((p) => p !== '').join('&');
  await page.goto(`/?${params}#${hash}`);
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.getByRole('main')).toBeVisible();
}

export type Mock = {
  failNext: (n: string, c: string, t?: number) => void;
  state: { admin: Record<string, unknown> };
};

/** Reads something from the mock server's admin state (mock server only). */
export async function mockState<T>(
  page: Page,
  pick: (admin: Record<string, unknown>) => T,
): Promise<T> {
  return page.evaluate(
    ([src]) => {
      const mock = (window as unknown as { __schedulerMock: Mock }).__schedulerMock;
      return (new Function('a', `return (${src as string})(a)`) as (a: unknown) => unknown)(
        mock.state.admin,
      );
    },
    [pick.toString()] as const,
  ) as Promise<T>;
}

export const A = S.admin;
