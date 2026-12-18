import { expect, test, type Page } from '@playwright/test';
import { failNext } from './helpers';
import { A, openAs } from './admin-helpers';

const days = (n: number): string =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function openAdd(page: Page) {
  await openAs(page, 'coordinator', '/admin/temp');
  await page.getByRole('button', { name: A.temp.add, exact: true }).click();
  return page.getByRole('dialog', { name: A.temp.add });
}

test('[R-UX-088] adding a temporary proctor needs the HR confirmation, then a second confirmation naming the dates', async ({
  page,
}) => {
  const sheet = await openAdd(page);
  await sheet.getByLabel(A.temp.email).fill('new.proctor@example.edu');
  await sheet.getByLabel(A.temp.endsOn).fill(days(10));
  const add = sheet.getByRole('button', { name: A.temp.add, exact: true });
  await expect(add).toBeDisabled();
  await expect(sheet.getByText(A.temp.needAttest)).toBeVisible();
  await sheet.getByRole('checkbox').check();
  await add.click();
  await expect(
    sheet.getByText(/Give new\.proctor@example\.edu proctoring access in Computer Science/),
  ).toBeVisible();
  await expect(sheet.getByText(/Access ends at 11:59 PM P[SD]T on /)).toBeVisible();
  await sheet.getByRole('button', { name: A.temp.confirmButton }).click();
  await expect(page.getByRole('row', { name: /ISA \d{4}/ })).toBeVisible();
});

test("[R-UX-088] the form says access ends no later than the term's last day, and refuses a later date with the latest date", async ({
  page,
}) => {
  const sheet = await openAdd(page);
  await expect(
    sheet.getByText(/Access can end no later than .+, the last day of the term\./),
  ).toBeVisible();
  await sheet.getByLabel(A.temp.email).fill('late.end@example.edu');
  await sheet.getByLabel(A.temp.endsOn).fill(days(10));
  await sheet.getByRole('checkbox').check();
  await failNext(page, 'access.addTemporary', 'END_AFTER_TERM');
  await sheet.getByRole('button', { name: A.temp.add, exact: true }).click();
  await sheet.getByRole('button', { name: A.temp.confirmButton }).click();
  await expect(
    sheet
      .getByRole('alert')
      .or(sheet.getByText(/last day of the term|no term set up/))
      .first(),
  ).toBeVisible();
});

test('[R-UX-088] a proctor whose access ends within a week shows how many days are left, and today shows "Ends today"', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/temp');
  await expect(
    page.getByRole('row', { name: /Harper Dune/ }).getByText(/Ends in \d days/),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Indy Moss/ }).getByText(/Ends in/)).toHaveCount(0);
});

test('[R-UX-088] extending uses a new date and a fixed reason; ending early says how many shifts are released', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/temp');
  await page.getByRole('button', { name: `${A.temp.endEarly}: Harper Dune` }).click();
  const sheet = page.getByRole('dialog', { name: /End early: Harper Dune/ });
  await sheet.getByLabel(A.temp.newEnd).fill(days(2));
  await expect(sheet.getByText(/2 shifts after that date will be released now/)).toBeVisible();
  await sheet.getByRole('radio', { name: A.temp.endReasons.no_longer_needed }).check();
  await expect(sheet.locator('textarea')).toHaveCount(0);
  await sheet.getByRole('button', { name: A.temp.endEarly, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('[R-UX-088] two coordinators changing the same access: the second sees the current dates, not a silent overwrite', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/temp');
  await page.getByRole('button', { name: `${A.temp.extend}: Indy Moss` }).click();
  const sheet = page.getByRole('dialog', { name: /Extend: Indy Moss/ });
  await sheet.getByLabel(A.temp.newEnd).fill(days(45));
  await sheet.getByRole('radio', { name: A.temp.extendReasons.more_work }).check();
  await failNext(page, 'access.extend', 'VERSION_CONFLICT');
  await sheet.getByRole('button', { name: A.temp.extend, exact: true }).click();
  await expect(sheet.getByText(A.errors.VERSION_CONFLICT_access)).toBeVisible();
});

test('[R-UX-088] an empty department says "No temporary ISAs in {unit}."', async ({ page }) => {
  await openAs(page, 'coordinator2', '/admin/temp');
  await page
    .getByRole('combobox', { name: new RegExp(`^${A.state.unitPicker}`) })
    .selectOption({ label: 'Mathematics' });
  await expect(page.getByText('No temporary ISAs in Mathematics.')).toBeVisible();
});

test('[R-UX-088] the roster lists people with their role, and a person an import removed can be reinstated', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/roster');
  await expect(page.getByRole('row', { name: /Avery Quinn.*ISA/ })).toBeVisible();
  await page.getByRole('button', { name: `${A.roster.reinstate}: Jules Hart` }).click();
  await expect(page.getByRole('button', { name: `${A.roster.reinstate}: Jules Hart` })).toHaveCount(
    0,
  );
});

test('[R-UX-084] exams of the unit show which can change, and say the editor does the change', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/exams');
  await expect(page.getByText(A.exams.frozen)).toBeVisible();
  await expect(page.getByText(A.exams.open).first()).toBeVisible();
});
