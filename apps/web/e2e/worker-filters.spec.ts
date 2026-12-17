import { expect, test } from '@playwright/test';
import { card, claimIn, goTo, openApp, reload, S } from './helpers';

test("[R-UX-041] P-43: department chips are All plus only the worker's own departments", async ({
  page,
}) => {
  await openApp(page, '/exams');
  const group = page.getByRole('group', { name: S.filters.units });
  await expect(group.getByRole('button')).toHaveText([
    S.filters.all,
    'Computer Science',
    'Mathematics',
    'Statistics',
  ]);
  await expect(group.getByRole('button', { name: S.filters.all })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('group', { name: S.filters.courses })).toHaveCount(0);
});

test('[R-UX-041] P-43: a department shows only its exams, with class chips that carry the course colour', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
  await expect(card(page, 'Final, MATH 150')).toBeVisible();
  await expect(card(page, 'Midterm 2, CS 160')).toHaveCount(0);
  const classes = page.getByRole('group', { name: S.filters.courses });
  await expect(classes.getByRole('button')).toHaveText([
    S.filters.allClasses,
    'MATH 150',
    'MATH 252',
  ]);
  const chip = classes.getByRole('button', { name: 'MATH 252', exact: true });
  const tone = await chip.getAttribute('data-course');
  await chip.click();
  await expect(card(page, 'Final, MATH 150')).toHaveCount(0);
  await expect(card(page, 'Final, MATH 252')).toHaveAttribute('data-course', tone ?? '');
});

test('[R-UX-041] P-43: the last filter is remembered on the device and holds no personal data', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
  await page.getByRole('button', { name: 'MATH 252', exact: true }).click();
  await reload(page);
  await expect(page.getByRole('button', { name: 'Mathematics', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(card(page, 'Final, MATH 252')).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('scheduler.filter'));
  expect(JSON.parse(stored ?? '{}')).toEqual({ unit: 'u2', course: 'MATH 252' });
});

test('[R-UX-041] T-57: signing out forgets the remembered filter', async ({ page }) => {
  await openApp(page, '/exams');
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('scheduler.filter'))).not.toBeNull();
  await goTo(page, '/more');
  await page.getByRole('button', { name: S.signin.signOut }).click();
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('scheduler.filter'))).toBeNull();
});

test("[R-UX-042] P-43: My hours shows the total across departments and each department's part", async ({
  page,
}) => {
  await openApp(page, '/hours');
  await expect(page.getByText(S.hours.totalAll)).toBeVisible();
  await expect(
    page.getByText('Computer Science: grading 10 hours, proctoring 3 hours'),
  ).toBeVisible();
  await expect(page.getByText('Mathematics: grading 4 hours, proctoring 3 hours')).toBeVisible();
  await expect(page.getByText(S.hours.unitsNote)).toBeVisible();
});

test('[R-UX-040] P-42: the first claim for a course asks for the not-enrolled confirmation, once', async ({
  page,
}) => {
  await openApp(page, '/exams', 'mockScenario=enrolment');
  await claimIn(page, 'Midterm 2, CS 160').click();
  const sheet = page.getByRole('dialog', { name: /not enrolled in CS 160 this semester/ });
  await expect(sheet).toHaveClass(/sc-glass/);
  await sheet.getByRole('button', { name: S.enrol.cancel }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'You claimed' })).toHaveCount(0);
  await claimIn(page, 'Midterm 2, CS 160').click();
  await page.getByRole('button', { name: S.enrol.confirm }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You claimed Midterm 2, CS 160,' }),
  ).toBeVisible();
  await goTo(page, '/slots');
  await goTo(page, '/exams');
  await claimIn(page, 'Midterm, CS 210').click();
  await expect(page.getByRole('dialog', { name: /not enrolled in CS 210/ })).toBeVisible();
});

test('[R-UX-040] P-42: the server code alone opens the sheet and never shows as raw text', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await page.evaluate(() =>
    (
      window as unknown as { __schedulerMock: { failNext: (n: string, c: string) => void } }
    ).__schedulerMock.failNext('slots.claim', 'NOT_ENROLLED_CONFIRMATION_REQUIRED'),
  );
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('button', { name: S.enrol.confirm })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('NOT_ENROLLED');
});
