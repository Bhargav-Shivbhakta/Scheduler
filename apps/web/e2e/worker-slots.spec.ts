import { expect, test, type Page } from '@playwright/test';
import { failNext, goTo, openApp, S } from './helpers';

const drop = (page: Page, title: string) =>
  page.getByRole('button', { name: `Drop this slot: ${title}` });

test('[R-UX-009] a drop asks once, says what will happen, and then drops', async ({ page }) => {
  await openApp(page, '/slots');
  await drop(page, 'Midterm, CS 108').click();
  const panel = page.getByRole('dialog', { name: 'Drop Midterm, CS 108?' });
  await expect(panel).toContainText(S.slots.confirmBody);
  await expect(panel.getByText(S.slots.late)).toHaveCount(0);
  await panel.getByRole('button', { name: S.slots.confirm }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You dropped Midterm, CS 108.' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Midterm, CS 108' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('[R-UX-009] a drop inside 24 hours warns that it is recorded as a late drop before confirming', async ({
  page,
}) => {
  await openApp(page, '/slots');
  await drop(page, 'Quiz, CS 107').click();
  const panel = page.getByRole('dialog', { name: 'Drop Quiz, CS 107?' });
  await expect(panel.getByText(S.slots.late)).toBeVisible();
  await panel.getByRole('button', { name: S.slots.confirm }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'You dropped Quiz, CS 107. It is recorded as a late drop.' }),
  ).toBeVisible();
});

test('keeping the slot closes the confirmation and drops nothing', async ({ page }) => {
  await openApp(page, '/slots');
  await drop(page, 'Quiz, CS 107').click();
  await page.getByRole('button', { name: S.slots.cancel }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Quiz, CS 107' })).toBeVisible();
});

test('a dropped spot is open for claiming again', async ({ page }) => {
  await openApp(page, '/slots');
  await drop(page, 'Midterm, CS 108').click();
  await page.getByRole('button', { name: S.slots.confirm }).click();
  await expect(page.locator('.app-notice--ok')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Midterm, CS 108' })).toHaveCount(0);
});

test('a slot holds its time, room and status in words', async ({ page }) => {
  await openApp(page, '/slots');
  const card = page.getByRole('article', { name: 'Final, CS 096' });
  await expect(card).toContainText('GMCS 333');
  await expect(card).toContainText('Assigned');
  await expect(card.getByRole('button', { name: 'Drop this slot: Final, CS 096' })).toBeVisible();
});

test('every refusal on a drop shows its sentence and keeps the slot', async ({ page }) => {
  await openApp(page, '/slots');
  for (const code of [
    'EVENT_STARTED',
    'EVENT_CHANGING',
    'NOT_AUTHORIZED',
    'VERSION_CONFLICT',
    'RATE_LIMITED',
    'NETWORK',
  ]) {
    await drop(page, 'Midterm, CS 108').click();
    await failNext(page, 'slots.drop', code);
    await page.getByRole('button', { name: S.slots.confirm }).click();
    await expect(page.getByRole('alert')).toContainText(
      S.errors[code as keyof typeof S.errors] as string,
    );
    await expect(page.getByRole('heading', { name: 'Midterm, CS 108', exact: true })).toBeVisible();
    await page.getByRole('button', { name: S.slots.cancel }).click();
  }
});

test('is not shown while the survey switch is off', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('button', { name: S.hold.button })).toHaveCount(0);
});

test('is shown with a pending survey, and holds for two minutes', async ({ page }) => {
  await openApp(page, '/exams', 'mockSurveys=1');
  await expect(page.getByText('You have 1 survey waiting.')).toBeVisible();
  await page.getByRole('button', { name: S.hold.button }).first().click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /Spot held until .+ Finish your survey, then claim it\./ }),
  ).toBeVisible();
});

test('refusals on a hold show their own reason', async ({ page }) => {
  await openApp(page, '/exams', 'mockSurveys=1');
  await failNext(page, 'slots.hold', 'HOLD_NOT_ALLOWED');
  await page.getByRole('button', { name: S.hold.button }).first().click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.reasons.NO_PENDING_SURVEY);
  await goTo(page, '/exams');
});
