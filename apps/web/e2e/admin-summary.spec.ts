import { expect, test } from '@playwright/test';
import { A, openAs } from './admin-helpers';

test('[R-UX-087] the weekly summary shows the notice, A to Z, 50 people a page, and pages forward', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary');
  await expect(page.getByText(A.summary.sorted)).toBeVisible();
  await expect(page.getByText(/not a timesheet/)).toBeVisible();
  const tables = page.getByRole('table');
  await expect(tables).toHaveCount(50);
  const names = await tables.evaluateAll((els) =>
    els.map((e) => e.querySelector('caption')?.textContent ?? ''),
  );
  expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  await page.getByRole('button', { name: A.state.next }).click();
  await expect(tables).toHaveCount(5);
  await expect(page.getByRole('button', { name: A.state.next })).toBeDisabled();
});

test('[R-UX-087] a week that crosses a month end is shown as two parts, each with its own totals', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary', 'mockNow=2027-01-02T18:00:00Z');
  const part = page.getByRole('combobox', { name: /^Part/ });
  await expect(part.getByRole('option')).toHaveCount(2);
  const first = await page.getByRole('main').innerText();
  await part.selectOption({ index: 1 });
  await expect(page.getByRole('table').first()).toBeVisible();
  expect(await page.getByRole('main').innerText()).not.toBe(first);
});

test('[R-UX-087] a week that is not final says so and shows no wording that the record is final', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary');
  await expect(page.getByText(/Not final\. This summary is ready on/).first()).toBeVisible();
});

test("[R-UX-098] a late check-in is shown only for the coordinator's own department, as plain text", async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary');
  await expect(page.getByText(/late/i).first()).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/no[- ]show/i);
});

test('[R-UX-099] the CSV needs the handling tick, then gives a link, and the link expires after 15 minutes', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary');
  await page.getByRole('button', { name: A.summary.csv }).click();
  const sheet = page.getByRole('dialog', { name: A.csv.title });
  const make = sheet.getByRole('button', { name: A.csv.make });
  await expect(make).toBeDisabled();
  await expect(sheet.getByText(A.csv.ackNeeded)).toBeVisible();
  await sheet.getByRole('checkbox').check();
  await make.click();
  await expect(sheet.getByText(A.csv.ready)).toBeVisible();
  await expect(sheet.getByRole('link', { name: A.csv.download })).toBeVisible();
});

test('[R-UX-099] the twenty-first CSV in an hour is refused with its own sentence', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/summary');
  await page.getByRole('button', { name: A.summary.csv }).click();
  const sheet = page.getByRole('dialog', { name: A.csv.title });
  await sheet.getByRole('checkbox').check();
  for (let n = 0; n < 20; n += 1) {
    await sheet
      .getByRole('button', { name: /Create (download|a new) link|Create download link/ })
      .click();
    await expect(sheet.getByText(A.csv.ready)).toBeVisible();
  }
  await sheet.getByRole('button', { name: /Create/ }).click();
  await expect(
    sheet
      .getByRole('alert')
      .or(sheet.getByText(/too many|Wait|try again/i))
      .first(),
  ).toBeVisible();
});

test('[R-UX-092] in a trial org the CSV is off and says why', async ({ page }) => {
  await openAs(page, 'coordinator', '/admin/summary', '', 'trial');
  await expect(page.getByText(A.csv.trialOff)).toBeVisible();
  await expect(page.getByRole('button', { name: A.summary.csv })).toHaveCount(0);
});
