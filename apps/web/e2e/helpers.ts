import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type strings from '../src/strings.json';

/** The same copy file the app uses, so tests check the words people read. */
export const S = JSON.parse(
  readFileSync(new URL('../src/strings.json', import.meta.url), 'utf8'),
) as typeof strings;

/** Opens the app at a hash route and signs in through the mock university sign-in. */
export async function openApp(page: Page, hash = '/exams', params = ''): Promise<void> {
  await page.goto(`/${params === '' ? '' : `?${params}`}#${hash}`);
  const signIn = page.getByRole('button', { name: S.signin.button });
  await signIn.click();
  await expect(page.getByRole('navigation', { name: S.nav.label }).first()).toBeAttached();
}

export async function goTo(page: Page, hash: string): Promise<void> {
  await page.evaluate(
    (h) =>
      new Promise<void>((resolve) => {
        window.location.hash = h;
        // Two frames: the route change is rendered before the next step runs.
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
    hash,
  );
}

type MockServer = { failNext: (n: string, c: string, t?: number, r?: string) => void };

/** Makes the next call of a callable fail with a typed code (mock server only). */
export async function failNext(page: Page, name: string, code: string, times = 1): Promise<void> {
  await page.evaluate(
    ([n, c, t]) => {
      const mock = (window as unknown as { __schedulerMock: MockServer }).__schedulerMock;
      mock.failNext(n as string, c as string, t as number);
    },
    [name, code, times] as const,
  );
}

export function card(page: Page, title: string) {
  return page.getByRole('article', { name: title });
}

export const claimIn = (page: Page, title: string) =>
  page.getByRole('button', { name: `Claim a spot in ${title}` });

/** Reloads the page. The session lives in memory only, so this signs in again; the mock server starts fresh. */
export async function reload(page: Page): Promise<void> {
  await page.reload();
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.getByRole('navigation', { name: S.nav.label }).first()).toBeAttached();
}
