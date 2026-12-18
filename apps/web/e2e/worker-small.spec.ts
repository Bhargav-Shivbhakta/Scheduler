import { expect, test, type Page } from '@playwright/test';
import { MOCK_NOW } from './mock-now';
import { failNext, goTo, openApp, S } from './helpers';

test('lists only the exam whose check-in window is open, and the person enters their own code', async ({
  page,
}) => {
  await openApp(page, '/checkin');
  await expect(page.getByRole('heading', { name: 'Final, CS 096' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quiz, CS 107' })).toHaveCount(0);
  await page.getByLabel(S.checkin.field).fill('482913');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /You are checked in for Final, CS 096,/ }),
  ).toBeVisible();
});

test('keeps digits only and at most 6', async ({ page }) => {
  await openApp(page, '/checkin');
  const field = page.getByLabel(S.checkin.field);
  await field.fill('12a34');
  await expect(field).toHaveValue('1234');
  await field.fill('123456789');
  await expect(field).toHaveValue('123456');
});

test('a short code is explained with the count, and nothing is sent', async ({ page }) => {
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.button }).click();
  const field = page.getByLabel(S.checkin.field);
  await expect(page.locator('.sc-error')).toHaveText(S.checkin.none);
  // The error is read with the field: focus is on it and it is described by the error.
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(new RegExp(S.checkin.none));
  await field.fill('12345');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(page.locator('.sc-error')).toHaveText('That code has 5 digits. Enter all 6.');
});

test('a wrong code says so and does not check in', async ({ page }) => {
  await openApp(page, '/checkin');
  await page.getByLabel(S.checkin.field).fill('000000');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.CODE_INVALID);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('after 5 wrong tries in a minute the person is asked to wait', async ({ page }) => {
  await openApp(page, '/checkin');
  for (let i = 0; i < 6; i += 1) {
    await page.getByLabel(S.checkin.field).fill('000000');
    await page.getByRole('button', { name: S.checkin.button }).click();
  }
  await expect(page.getByRole('alert')).toContainText(S.errors.RATE_LIMITED);
});

test('shows an empty state outside the window', async ({ page }) => {
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Drop this slot: Final, CS 096' }).click();
  await page.getByRole('button', { name: S.slots.confirm }).click();
  await expect(page.locator('.app-notice--ok')).toBeVisible();
  await goTo(page, '/checkin');
  await expect(page.getByText(S.checkin.empty)).toBeVisible();
});

test('the code never appears in the page address, storage or console', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await openApp(page, '/checkin');
  await page.getByLabel(S.checkin.field).fill('482913');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(page.getByRole('status')).toBeVisible();
  expect(page.url()).not.toContain('482913');
  const stored = await page.evaluate(
    () =>
      JSON.stringify([localStorage, sessionStorage]) +
      JSON.stringify(Object.entries(sessionStorage)),
  );
  expect(stored).not.toContain('482913');
  expect(logs.join('\n')).not.toContain('482913');
});

test('[R-HRS-002] at exactly 20 hours it shows the credit and no hours message', async ({
  page,
}) => {
  await openApp(page, '/hours');
  await expect(page.getByRole('heading', { name: S.hours.label })).toBeVisible();
  const card = page.locator('section.sc-card');
  await expect(card).toContainText('Grading allocated');
  await expect(card).toContainText('14 hours');
  await expect(card).toContainText('Proctoring claimed');
  await expect(card).toContainText('6 hours');
  await expect(card).toContainText('0 hours');
  await expect(card).toContainText(S.hours.note);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('says "credit, not a timesheet" and never calls the figures hours worked', async ({
  page,
}) => {
  await openApp(page, '/hours');
  await expect(page.getByText(/credit, not a timesheet/i).first()).toBeVisible();
  await expect(page.getByText(/hours worked/i)).toHaveCount(0);
});

test('a failed load shows its sentence', async ({ page }) => {
  await openApp(page);
  await failNext(page, 'hours.mine', 'NOT_AUTHORIZED');
  await goTo(page, '/hours');
  await expect(page.getByRole('alert')).toHaveText(S.errors.NOT_AUTHORIZED);
});

async function addOnce(page: Page, date = '2099-01-05') {
  await page.getByRole('radio', { name: S.busy.kindOnce }).check();
  await page.getByLabel(S.busy.date).fill(date);
  await page.getByLabel(S.busy.start).fill('09:00');
  await page.getByLabel(S.busy.end).fill('10:30');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
}

test('has times only: no reason, note or text field', async ({ page }) => {
  await openApp(page, '/busy');
  await expect(page.locator('textarea')).toHaveCount(0);
  await expect(page.locator('input[type=text], input:not([type])')).toHaveCount(0);
  await expect(page.getByLabel(/reason|why|note|description/i)).toHaveCount(0);
});

test('adds a one-time block and shows its times in the organization time zone', async ({
  page,
}) => {
  await openApp(page, '/busy');
  await addOnce(page);
  await expect(page.getByRole('status').filter({ hasText: S.busy.added })).toBeVisible();
  await expect(page.getByText('Mon, Jan 5, 9:00 to 10:30 AM')).toBeVisible();
});

test('adds a weekly block', async ({ page }) => {
  await openApp(page, '/busy');
  await page.getByRole('radio', { name: S.busy.kindWeekly }).check();
  await page.getByLabel(S.busy.day).selectOption({ label: 'Tuesday' });
  await page.getByLabel(S.busy.start).fill('13:00');
  await page.getByLabel(S.busy.end).fill('14:00');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  await expect(page.getByText('Every Tuesday, 1:00 PM to 2:00 PM')).toBeVisible();
});

test('explains missing or backwards times in a sentence', async ({ page }) => {
  await openApp(page, '/busy');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(S.busy.needTimes);
  await page.getByLabel(S.busy.start).fill('10:00');
  await page.getByLabel(S.busy.end).fill('09:00');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(S.busy.endBeforeStart);
  await page.getByLabel(S.busy.end).fill('11:00');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(S.busy.needDate);
});

test('warns when a block overlaps a slot the person holds', async ({ page }) => {
  await openApp(page, '/busy');
  const day = new Date(MOCK_NOW + 3 * 86_400_000);
  const ymd = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(d);
  await page.getByRole('radio', { name: S.busy.kindOnce }).check();
  await page.getByLabel(S.busy.date).fill(ymd(day));
  await page.getByLabel(S.busy.start).fill('00:00');
  await page.getByLabel(S.busy.end).fill('23:59');
  await page.getByRole('button', { name: S.busy.add, exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: S.busy.addedWarn })).toBeVisible();
});

test('[R-UX-010] a removed block can be undone within 10 seconds, and the undo then goes away', async ({
  page,
}) => {
  await page.clock.install();
  await openApp(page, '/busy');
  await addOnce(page);
  await page.getByRole('button', { name: /^Remove busy time/ }).click();
  await expect(page.getByRole('status').filter({ hasText: S.busy.removed })).toBeVisible();
  await expect(page.getByText(S.busy.empty)).toBeVisible();
  await page.getByRole('button', { name: S.busy.undo }).click();
  await expect(page.getByText('Mon, Jan 5, 9:00 to 10:30 AM')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: S.busy.restored })).toBeVisible();
  await page.getByRole('button', { name: /^Remove busy time/ }).click();
  await expect(page.getByRole('button', { name: S.busy.undo })).toBeVisible();
  await page.clock.fastForward(10_500);
  await expect(page.getByRole('button', { name: S.busy.undo })).toHaveCount(0);
});

test('a refused add shows its sentence', async ({ page }) => {
  await openApp(page, '/busy');
  await failNext(page, 'busy.add', 'INVALID_INPUT');
  await addOnce(page);
  await expect(page.getByRole('alert')).toHaveText(S.errors.INVALID_INPUT);
});
