import { expect, type Page } from '@playwright/test';
import { card, claimIn, goTo, S } from './helpers';

/** Opens the app with every extra state on My slots: ended requests, a missed check-in, a moved shift. */
export const ALL_STATES =
  'mockScenario=outcomes&mockScenario=nocheckin&mockScenario=moved&mockScenario=changed';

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
    name: 'walk-in confirms they are not enrolled',
    hash: '/confirm/orgs/o1/units/u1/offerings/off1/t1',
    prepare: async (page) => {
      await expect(
        page.getByRole('heading', { name: /not enrolled in CS 210 this semester/ }).first(),
      ).toBeVisible();
    },
  },
  {
    name: 'over-20 request',
    hash: '/exams',
    prepare: async (page) => {
      await claimIn(page, 'Midterm 1, CS 150').click();
      await expect(page.getByRole('heading', { name: /Ask for approval/ })).toBeVisible();
    },
  },
  {
    name: 'exams filtered by department and class',
    hash: '/exams',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
      await page.getByRole('button', { name: 'MATH 252', exact: true }).click();
      await expect(page.getByRole('group', { name: S.filters.courses })).toBeVisible();
    },
  },
  {
    name: 'not enrolled confirmation',
    hash: '/exams',
    prepare: async (page) => {
      await page.getByRole('button', { name: S.filters.all, exact: true }).click();
      await page.evaluate(() =>
        (
          window as unknown as { __schedulerMock: { state: { confirmedCourses: Set<string> } } }
        ).__schedulerMock.state.confirmedCourses.clear(),
      );
      await claimIn(page, 'Midterm, CS 210').click();
      await expect(page.getByRole('heading', { name: /not enrolled in CS 210/ })).toBeVisible();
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
  { name: 'download my records', hash: '/records' },
  {
    name: 'late drop confirmation',
    hash: '/slots',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Drop this slot: Quiz, CS 107' }).click();
      await expect(page.getByText(S.slots.late)).toBeVisible();
    },
  },
  {
    name: 'moved shift keep or release',
    hash: '/slots',
    prepare: async (page) => {
      await page.getByRole('button', { name: S.overcap.moveKeep }).click();
      await expect(page.getByRole('heading', { name: /Ask for approval/ })).toBeVisible();
    },
  },
  {
    name: 'add to calendar sheet',
    hash: '/slots',
    prepare: async (page) => {
      // Earlier screens leave a sheet open; leave the screen to close it.
      await goTo(page, '/more');
      await goTo(page, '/slots');
      await page.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }).click();
      await expect(page.getByText(S.calendar.oneTime)).toBeVisible();
    },
  },
  {
    name: 'correction reason',
    hash: '/slots',
    prepare: async (page) => {
      await goTo(page, '/more');
      await goTo(page, '/slots');
      await page.getByRole('button', { name: 'Ask for a correction: Final, CS 096' }).click();
      await expect(page.getByRole('dialog', { name: /Ask for a correction/ })).toBeVisible();
    },
  },
  { name: 'check in', hash: '/checkin' },
  {
    name: 'check in scanning',
    hash: '/checkin',
    prepare: async (page) => {
      await page.evaluate(() => {
        const w = window as unknown as Record<string, unknown>;
        w['BarcodeDetector'] = class {
          detect() {
            return Promise.resolve([]);
          }
        };
        navigator.mediaDevices.getUserMedia = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          return Promise.resolve(canvas.captureStream());
        };
      });
      await page.getByRole('button', { name: S.checkin.scan }).click();
      await expect(page.getByText(S.checkin.scanning)).toBeVisible();
    },
  },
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
  { name: 'privacy notice', hash: '/privacy' },
  { name: 'FERPA rights', hash: '/ferpa' },
  { name: 'accessibility statement', hash: '/accessibility' },
];

/** Shows a screen. State from earlier screens stays, as it does for a real person. */
export async function showScreen(page: Page, screen: ScreenCase): Promise<void> {
  if (screen.hash === '/exams') {
    // Start from the default list: forget the remembered filter and leave the screen first.
    await page.evaluate(() => localStorage.removeItem('scheduler.filter'));
    await goTo(page, '/more');
  }
  await goTo(page, screen.hash);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByText(S.app.loading, { exact: true })).toHaveCount(0);
  if (screen.hash === '/exams') {
    await expect(card(page, 'Midterm 2, CS 160').or(page.getByText(S.exams.empty))).toBeVisible();
  }
  await screen.prepare?.(page);
}
