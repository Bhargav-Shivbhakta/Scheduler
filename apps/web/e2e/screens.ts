import { expect, type Page } from '@playwright/test';
import { card, claimIn, goTo, S } from './helpers';

export interface ScreenCase {
  readonly name: string;
  readonly hash: string;
  /** Moves the screen into a state worth checking: a sheet, a warning, a result. */
  readonly prepare?: (page: Page) => Promise<void>;
}

/** Every worker screen and its main states. */
export const SCREENS: readonly ScreenCase[] = [
  { name: 'open exams', hash: '/exams' },
  {
    name: 'over-20 request',
    hash: '/exams',
    prepare: async (page) => {
      await claimIn(page, 'Midterm 1, CS 150').click();
      await expect(page.getByRole('heading', { name: /Ask your coordinator/ })).toBeVisible();
    },
  },
  {
    name: 'exam taken with similar exams',
    hash: '/exams',
    prepare: async (page) => {
      await claimIn(page, 'Final, MATH 150').click();
      await expect(page.getByRole('heading', { name: S.exams.similarTitle })).toBeVisible();
    },
  },
  { name: 'my slots', hash: '/slots' },
  {
    name: 'late drop confirmation',
    hash: '/slots',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Drop this slot: Quiz, CS 107' }).click();
      await expect(page.getByText(S.slots.late)).toBeVisible();
    },
  },
  { name: 'check in', hash: '/checkin' },
  { name: 'my hours', hash: '/hours' },
  { name: 'more', hash: '/more' },
  { name: 'busy times', hash: '/busy' },
  { name: 'notifications', hash: '/prefs' },
  { name: 'calendar feed', hash: '/calendar' },
  {
    name: 'calendar link shown',
    hash: '/calendar',
    prepare: async (page) => {
      await page.getByRole('button', { name: S.calendar.create }).click();
      await expect(page.getByText(S.calendar.urlNote)).toBeVisible();
    },
  },
  { name: 'exam from a notification link', hash: '/exams/e1' },
];

/** Shows a screen. State from earlier screens stays, as it does for a real person. */
export async function showScreen(page: Page, screen: ScreenCase): Promise<void> {
  await goTo(page, screen.hash);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByText(S.app.loading, { exact: true })).toHaveCount(0);
  if (screen.hash === '/exams') {
    await expect(card(page, 'Midterm 2, CS 160').or(page.getByText(S.exams.empty))).toBeVisible();
  }
  await screen.prepare?.(page);
}
