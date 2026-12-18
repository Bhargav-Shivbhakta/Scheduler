import { expect, test } from '@playwright/test';
import { claimIn, failNext, openApp, S } from './helpers';

const TITLE = 'Midterm 1, CS 150';

test("[R-UX-006] the warning is a sentence with the person's own numbers", async ({ page }) => {
  await openApp(page);
  await claimIn(page, TITLE).click();
  const sheet = page.getByRole('dialog', { name: /Ask for approval/ });
  await expect(sheet).toContainText(
    'This would bring you to 22 hours this week (14 hours grading allocated + 8 hours proctoring). The limit is 20 hours.',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('two steps: reason and campus-job answer first, then the fixed text to agree to', async ({
  page,
}) => {
  await openApp(page);
  await claimIn(page, TITLE).click();
  const next = page.getByRole('button', { name: S.overcap.continue });
  await expect(next).toBeDisabled();
  await page.getByRole('radio', { name: S.overcap.reasons.supervisor_reduced_grading }).check();
  await expect(next).toBeDisabled();
  await page.getByRole('radio', { name: S.overcap.no, exact: true }).check();
  await next.click();
  await expect(
    page.getByText(
      /If I end up working more, I will tell my coordinator so all my hours are recorded and paid\./,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      /I will grade no more than 12 hours for your department in the week of [A-Z][a-z]{2} \d+, so my total stays within 20 hours\./,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Your coordinator decides by .+ If no one decides, the spot reopens\./),
  ).toBeVisible();
  const send = page.getByRole('button', { name: S.overcap.send });
  await expect(send).toBeDisabled();
  await page.getByRole('checkbox', { name: S.overcap.confirmLabel }).check();
  await send.click();
  await expect(
    page.getByRole('status').filter({
      hasText:
        /Request sent for Midterm 1, CS 150\. Your coordinator decides by .+ If no one decides, the spot reopens\./,
    }),
  ).toBeVisible();
  await page.getByRole('link', { name: S.nav.slots }).first().click();
  await expect(page.getByText(/Waiting for your coordinator\. Decision due by/)).toBeVisible();
  await expect(page.getByRole('button', { name: `Drop this slot: ${TITLE}` })).toHaveCount(0);
});

test('cancelling the request leaves the exam unclaimed', async ({ page }) => {
  await openApp(page);
  await claimIn(page, TITLE).click();
  await page.getByRole('button', { name: S.overcap.cancel }).click();
  await expect(page.getByRole('heading', { name: /Ask for approval/ })).toHaveCount(0);
  await expect(claimIn(page, TITLE)).toBeEnabled();
});

test('back from the confirmation returns to the questions', async ({ page }) => {
  await openApp(page);
  await claimIn(page, TITLE).click();
  await page.getByRole('radio', { name: S.overcap.reasons.other }).check();
  await page.getByRole('radio', { name: S.overcap.yes, exact: true }).check();
  await page.getByRole('button', { name: S.overcap.continue }).click();
  await page.getByRole('button', { name: S.overcap.back }).click();
  await expect(page.getByRole('radio', { name: S.overcap.reasons.other })).toBeChecked();
});

for (const code of [
  'OVER_CAP_TOO_LATE',
  'OVER_CAP_NOT_APPROVABLE',
  'REQUEST_ALREADY_PENDING',
  'NEEDS_WORKER_RECONFIRM',
  'HOUR_CAP_HARD',
  'HOUR_CAP_SOFT',
] as const) {
  test(`sending the request can be refused with ${code}, shown as a sentence`, async ({ page }) => {
    await openApp(page);
    await claimIn(page, TITLE).click();
    await page.getByRole('radio', { name: S.overcap.reasons.other }).check();
    await page.getByRole('radio', { name: S.overcap.no, exact: true }).check();
    await page.getByRole('button', { name: S.overcap.continue }).click();
    await page.getByRole('checkbox', { name: S.overcap.confirmLabel }).check();
    await failNext(page, 'slots.claim', code);
    await page.getByRole('button', { name: S.overcap.send }).click();
    await expect(page.getByRole('alert')).toHaveText(S.errors[code].replace('{limit}', '20 hours'));
  });
}
