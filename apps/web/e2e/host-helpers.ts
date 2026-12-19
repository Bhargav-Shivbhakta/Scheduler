import { expect, type Page } from '@playwright/test';
import { openApp, S } from './helpers';

export const H = S.host;

/**
 * Opens the app as a professor on the mock server, with the page clock under test control:
 * `page.clock.runFor` moves both the app and the mock server forward together.
 */
export async function openHost(page: Page, hash = '/host', params = ''): Promise<void> {
  await page.clock.install();
  await openApp(page, hash, `mockRole=host${params === '' ? '' : `&${params}`}`);
  await expect(page.locator('h1')).toBeVisible();
}

type Hand = {
  host: {
    events: Record<string, unknown>[];
    disclosures: { views: number }[];
    codeCalls: Record<string, number[]>;
  };
  failNext: (n: string, c: string, t?: number) => void;
};

/** Runs a function against the mock server's own state (names are generated; nothing real). */
export async function inMock<T>(page: Page, fn: (mock: Hand) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__schedulerMock)`) as Promise<T>;
}

/** Makes the page look hidden (a sleeping or backgrounded tab), or visible again. */
export async function setVisible(page: Page, visible: boolean): Promise<void> {
  await page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (v ? 'visible' : 'hidden'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visible);
}

/** Milliseconds from now to the end of the current code (the next whole minute). */
export const toNextMinute = (page: Page): Promise<number> =>
  page.evaluate(() => 60_000 - (Date.now() % 60_000));

export const row = (page: Page, name: string) => page.locator('li.app-host-row', { hasText: name });
