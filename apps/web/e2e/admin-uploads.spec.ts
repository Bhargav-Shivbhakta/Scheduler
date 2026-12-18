import { expect, test, type Page } from '@playwright/test';
import { A, openAs } from './admin-helpers';

const file = {
  name: 'generated-roster.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from('email,name\nx@example.edu,X\n'),
};

async function startRoster(page: Page, extra = '') {
  await openAs(page, 'coordinator', '/admin/uploads', extra);
  await page.getByRole('radio', { name: A.import.kinds.roster }).check();
  await page.getByLabel(A.import.choose).setInputFiles(file);
  await page.getByRole('button', { name: A.import.start }).click();
  await expect(page.getByRole('heading', { name: A.import.issuesTitle })).toBeVisible();
}

async function fixBlocking(page: Page) {
  await page.getByLabel('Field for column D').selectOption({ label: 'Name' });
  await page.getByRole('button', { name: /Map the column: Row 1, column D/ }).click();
  await expect(page.getByRole('button', { name: /Map the column: Row 1, column D/ })).toHaveCount(
    0,
  );
}

test('[R-UX-089] a roster upload needs every step before Save is enabled, and says what is missing', async ({
  page,
}) => {
  await startRoster(page);
  const save = page.getByRole('button', { name: A.import.commit });
  await expect(save).toBeDisabled();
  await expect(page.getByText(A.import.commitNeeds)).toBeVisible();
  await expect(page.getByText(A.import.rosterAttest).first()).toBeVisible();
  await fixBlocking(page);
  await expect(save).toBeDisabled();
});

test('[R-UX-089] removals and additions are typed as numbers, a wrong number keeps Save disabled, a second confirmation is asked above 20', async ({
  page,
}) => {
  await startRoster(page);
  await fixBlocking(page);
  await expect(page.getByText('Removed Person 1', { exact: true })).toBeVisible();
  const save = page.getByRole('button', { name: A.import.commit });
  await page.getByLabel('This removes 25 people. Type 25 to confirm.').fill('24');
  await page.getByLabel('This adds 30 people. Type 30 to confirm.').fill('30');
  await page.getByRole('checkbox', { name: A.import.second }).check();
  await page.getByRole('checkbox', { name: A.import.rosterAttest }).check();
  await expect(save).toBeDisabled();
  await page.getByLabel('This removes 25 people. Type 25 to confirm.').fill('25');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText(/Saved\. 1,?270 rows are in the app\./)).toBeVisible();
});

test('[R-UX-089] at most 200 of each kind of problem are listed, with the whole count and a note', async ({
  page,
}) => {
  await startRoster(page);
  await expect(
    page.getByRole('heading', { name: 'Email address outside the university: 250' }),
  ).toBeVisible();
  await expect(page.getByText(A.import.issueShown)).toBeVisible();
  const group = page.getByRole('region', { name: 'Email address outside the university' });
  await expect(group.getByRole('listitem')).toHaveCount(200);
});

test('[R-UX-089] saving shows progress in a polite live region until it is saved', async ({
  page,
}) => {
  await startRoster(page, 'mockScenario=slowCommit');
  await fixBlocking(page);
  await page.getByLabel('This removes 25 people. Type 25 to confirm.').fill('25');
  await page.getByLabel('This adds 30 people. Type 30 to confirm.').fill('30');
  await page.getByRole('checkbox', { name: A.import.second }).check();
  await page.getByRole('checkbox', { name: A.import.rosterAttest }).check();
  await page.getByRole('button', { name: A.import.commit }).click();
  const live = page.getByRole('status').filter({ hasText: /Saving 412 of 1,280 rows/ });
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(page.getByText(/Saved\./)).toBeVisible({ timeout: 15_000 });
});

test('[R-UX-089] a second import of the same kind says another is in progress', async ({
  page,
}) => {
  await startRoster(page);
  await page.evaluate(() => (window.location.hash = '/admin/more'));
  await page.evaluate(() => (window.location.hash = '/admin/uploads'));
  await page.getByRole('radio', { name: A.import.kinds.roster }).check();
  await page.getByLabel(A.import.choose).setInputFiles(file);
  await page.getByRole('button', { name: A.import.start }).click();
  await expect(
    page.getByText(/Another import of this kind is in progress \(started /),
  ).toBeVisible();
});

test('[R-UX-092] in a trial org uploads are off, by address too, and the People tab does not offer them', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/uploads', '', 'trial');
  await expect(page.getByText(A.import.trialOff)).toBeVisible();
  await page.evaluate(() => (window.location.hash = '/admin/people'));
  await expect(page.getByRole('link', { name: A.title.uploads })).toHaveCount(0);
});

test('[R-UX-092] a demo organization says to upload only generated files', async ({ page }) => {
  await openAs(page, 'coordinator', '/admin/uploads', '', 'demo');
  await expect(page.getByText(A.import.demo)).toBeVisible();
});
