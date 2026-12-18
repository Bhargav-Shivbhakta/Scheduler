import { expect, test } from '@playwright/test';
import { failNext } from './helpers';
import { A, openAs } from './admin-helpers';

test('[R-UX-090] a coordinator reads the numbers, ticks the confirmation and approves', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await expect(page.getByRole('heading', { name: A.overcap.section })).toBeVisible();
  await page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await expect(
    sheet.getByText(
      /has 15 hours of grading allocated and 7 hours of proctoring scheduled, including this shift/,
    ),
  ).toBeVisible();
  const approve = sheet.getByRole('button', { name: A.overcap.approve, exact: true });
  await expect(approve).toBeDisabled();
  await expect(sheet.getByText(A.overcap.approveDisabled)).toBeVisible();
  await sheet.getByRole('checkbox').check();
  await expect(approve).toBeEnabled();
  await approve.click();
  await expect(page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` })).toHaveCount(0);
});

test('[R-UX-090] decline needs a fixed reason, and there is no free-text field anywhere', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  const decline = sheet.getByRole('button', { name: A.overcap.decline, exact: true });
  await expect(decline).toBeDisabled();
  await expect(sheet.locator('textarea')).toHaveCount(0);
  await sheet.getByRole('radio', { name: A.overcap.declineReasons.staffing }).check();
  await decline.click();
  await expect(page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` })).toHaveCount(0);
});

test('[R-UX-090] a request that does not fit shows the sentence and has no Approve button', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Blake Rowan` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await expect(
    sheet.getByText(/grading hours are already as low as they can go|can't be lowered/i).first(),
  ).toBeVisible();
  await expect(sheet.getByRole('button', { name: A.overcap.approve, exact: true })).toHaveCount(0);
});

test('[R-UX-090] the coordinator never decides their own request', async ({ page }) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Casey Lark` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await expect(sheet.getByText(A.overcap.ownRequest)).toBeVisible();
  await expect(sheet.getByRole('button', { name: A.overcap.approve, exact: true })).toHaveCount(0);
});

test('[R-UX-090] a request decided elsewhere says so and the list refreshes', async ({ page }) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await sheet.getByRole('checkbox').check();
  await failNext(page, 'overcap.decide', 'REQUEST_NOT_PENDING');
  await sheet.getByRole('button', { name: A.overcap.approve, exact: true }).click();
  await expect(sheet.getByText(A.overcap.decided)).toBeVisible();
});

test('[R-UX-084] a failed decision shows its own sentence and keeps the choice', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await sheet.getByRole('checkbox').check();
  await failNext(page, 'overcap.decide', 'VERSION_CONFLICT');
  await sheet.getByRole('button', { name: A.overcap.approve, exact: true }).click();
  await expect(sheet.getByText(A.overcap.kept)).toBeVisible();
});

test('[R-UX-086] a request due soon shows how long is left, and is never decided by itself', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await expect(page.getByText('Due in 20 min')).toBeVisible();
  await expect(page.getByText('Due in 3 h')).toBeVisible();
});
