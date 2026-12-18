import { expect, type Page } from '@playwright/test';
import { goTo } from './helpers';
import { H } from './host-helpers';

export interface HostScreen {
  readonly name: string;
  readonly hash: string;
  /** Moves the screen into a state worth checking: a sheet, a refusal, a result. */
  readonly prepare?: (page: Page) => Promise<void>;
}

export interface HostGroup {
  /** Mock switches for this set of screens (generated names only; never a trial or staging org). */
  readonly params: string;
  readonly screens: readonly HostScreen[];
}

export const dismiss = async (page: Page) => {
  const close = page.getByRole('button', { name: H.checkin.popupClose });
  if (await close.isVisible().catch(() => false)) await close.click();
};
export const leave = async (page: Page, to: string) => {
  await goTo(page, '/host/more');
  await goTo(page, to);
};

export const mark = async (page: Page) => {
  await dismiss(page);
  await page.getByRole('button', { name: /^Mark present: Ava Lee/ }).click();
  await expect(page.getByRole('dialog', { name: 'Mark Ava Lee present?' })).toBeVisible();
};

export const walk = async (page: Page, step: 1 | 2 | 3) => {
  await dismiss(page);
  await page.getByRole('button', { name: H.walkin.button }).click();
  const sheet = page.getByRole('dialog');
  if (step === 1) return;
  await sheet.getByLabel('Cam Diaz').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  if (step === 2) return;
  await sheet.getByLabel(H.walkin.search).fill('Ivo');
  await sheet.getByRole('button', { name: H.walkin.searchButton }).click();
  await sheet.getByRole('button', { name: 'Choose Ivo Marsh' }).click();
};
