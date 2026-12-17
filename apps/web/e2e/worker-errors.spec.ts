import { expect, test, type Page } from '@playwright/test';
import { ERROR_CODES } from '../src/api/types';
import { claimIn, failNext, goTo, openApp, reload, S } from './helpers';

const sentence = (code: string): string => (S.errors as Record<string, unknown>)[code] as string;
const reasonFor = (code: string): string =>
  code === 'NOT_ELIGIBLE'
    ? S.errors.reasons.TIME_CONFLICT
    : code === 'HOLD_NOT_ALLOWED'
      ? S.errors.reasons.NO_PENDING_SURVEY
      : sentence(code);
const text = (code: string): string => reasonFor(code);
const NOT_ERRORS_HERE = new Set(['SESSION_EXPIRED']);
const CODES = [...ERROR_CODES, 'NETWORK'].filter((c) => !NOT_ERRORS_HERE.has(c));

const expected = (code: string): string =>
  code === 'RATE_LIMITED'
    ? `${S.errors.RATE_LIMITED} Try again in 3 seconds.`
    : text(code).replace('{limit}', '20 hours');

/** Loads a screen again with the next call of `name` failing, once per code. */
async function eachLoadFailure(page: Page, name: string, from: string, to: string) {
  for (const code of CODES) {
    await goTo(page, from);
    await failNext(page, name, code);
    await goTo(page, to);
    const alert = page.getByRole('alert').first();
    await expect(alert, code).toHaveText(expected(code));
    await expect(alert, code).not.toContainText(/[A-Z]{3,}_[A-Z_]+/);
  }
}

test('[R-UX-011] open exams: loading the list', async ({ page }) => {
  await openApp(page, '/exams');
  await eachLoadFailure(page, 'slots.listOpen', '/more', '/exams');
});

test('[R-UX-011] open exams: claiming a spot', async ({ page }) => {
  test.setTimeout(240_000);
  await openApp(page, '/exams');
  for (const code of CODES) {
    if (code === 'NEEDS_HOUR_REASON' || code === 'NEEDS_OVER_CAP_REQUEST') continue;
    if (code === 'NOT_ENROLLED_CONFIRMATION_REQUIRED') continue;
    const times = code === 'BUSY_RETRY' ? 3 : 1;
    await failNext(page, 'slots.claim', code, times);
    await claimIn(page, 'Midterm 2, CS 160').click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code), {
      timeout: 15_000,
    });
    await expect(page.getByRole('alert').first()).not.toContainText(code);
    await reload(page);
  }
});

test('[R-UX-011] open exams: a claim that needs approval opens the over-20 request, for both codes', async ({
  page,
}) => {
  await openApp(page, '/exams');
  for (const code of ['NEEDS_HOUR_REASON', 'NEEDS_OVER_CAP_REQUEST']) {
    await failNext(page, 'slots.claim', code);
    await claimIn(page, 'Midterm 2, CS 160').click();
    await expect(
      page.getByRole('heading', { name: /Ask for approval: Midterm 2, CS 160/ }),
    ).toBeVisible();
    await page.getByRole('button', { name: S.overcap.cancel }).click();
  }
});

test('[R-UX-011] open exams: holding a spot', async ({ page }) => {
  await openApp(page, '/exams', 'mockSurveys=1');
  for (const code of CODES) {
    await failNext(page, 'slots.hold', code);
    await page.getByRole('button', { name: S.hold.button }).first().click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
    await reload(page);
  }
});

test('[R-UX-011] my slots: loading and dropping', async ({ page }) => {
  await openApp(page, '/slots');
  await eachLoadFailure(page, 'slots.listMine', '/more', '/slots');
  await goTo(page, '/more');
  await goTo(page, '/slots');
  for (const code of CODES) {
    await page.getByRole('button', { name: 'Drop this slot: Midterm, CS 108' }).click();
    await failNext(page, 'slots.drop', code);
    await page.getByRole('button', { name: S.slots.confirm }).click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
    await page.getByRole('button', { name: S.slots.cancel }).click();
  }
});

test('[R-UX-011] check in', async ({ page }) => {
  await openApp(page, '/checkin');
  for (const code of CODES) {
    await page.getByLabel(S.checkin.field).fill('482913');
    await failNext(page, 'attendance.checkIn', code);
    await page.getByRole('button', { name: S.checkin.button }).click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
});

test('[R-UX-011] my hours: loading', async ({ page }) => {
  await openApp(page, '/hours');
  for (const code of CODES) {
    await failNext(page, 'hours.mine', code);
    await goTo(page, '/more');
    await goTo(page, '/hours');
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
});

test('[R-UX-011] busy times: loading, adding, removing', async ({ page }) => {
  await openApp(page, '/busy');
  const add = async () => {
    await page.getByRole('radio', { name: S.busy.kindWeekly }).check();
    await page.getByLabel(S.busy.start).fill('09:00');
    await page.getByLabel(S.busy.end).fill('10:00');
    await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  };
  for (const code of CODES) {
    await failNext(page, 'busy.add', code);
    await add();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
  await add();
  await expect(page.getByRole('button', { name: /^Remove busy time/ }).first()).toBeVisible();
  for (const code of CODES) {
    await failNext(page, 'busy.remove', code);
    await page
      .getByRole('button', { name: /^Remove busy time/ })
      .first()
      .click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
  for (const code of CODES) {
    await failNext(page, 'busy.list', code);
    await goTo(page, '/more');
    await goTo(page, '/busy');
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
});

test('[R-UX-011] notifications and calendar', async ({ page }) => {
  await openApp(page, '/prefs');
  for (const code of CODES) {
    await failNext(page, 'prefs.update', code);
    await page.getByRole('checkbox', { name: S.prefs.types.slotsOpen }).click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
  await goTo(page, '/calendar');
  for (const code of CODES) {
    await failNext(page, 'calendar.rotateToken', code);
    await page.getByRole('button', { name: S.calendar.create }).click();
    await expect(page.getByRole('alert').first(), code).toHaveText(expected(code));
  }
});
