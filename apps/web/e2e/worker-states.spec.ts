import { expect, test } from '@playwright/test';
import { goTo, openApp, S } from './helpers';

const ALL = 'mockScenario=outcomes&mockScenario=nocheckin&mockScenario=moved';

test('ended over-20 requests show the approved, declined and expired sentences', async ({
  page,
}) => {
  await openApp(page, '/slots', ALL);
  await expect(
    page.getByText(
      'Approved. Your grading this week is now 12 hours. Do not grade more than 12 hours.',
      { exact: false },
    ),
  ).toBeVisible();
  await expect(
    page.getByText('Your request for Quiz 2, CS 107 was not approved. The spot has reopened.'),
  ).toBeVisible();
  await expect(
    page.getByText(
      'No one decided your request for Final, CS 096 in time, so the spot has reopened.',
      {
        exact: false,
      },
    ),
  ).toBeVisible();
});

test('[R-UX-049] a missing check-in says so in the review wording, with both ways to correct it', async ({
  page,
}) => {
  await openApp(page, '/slots', ALL);
  const c = page.getByRole('article', { name: 'Final, CS 096' }).first();
  await expect(c.locator('.sc-badge')).toHaveText(S.slots.noCheckin);
  await expect(c.getByText('ask your professor to mark you present by')).toBeVisible();
  await expect(c.getByText('or ask for a correction by')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/no-show|absent|missed|failed/i);
  await c.getByRole('button', { name: S.slots.correct }).click();
  const sheet = page.getByRole('dialog', { name: /Ask for a correction: Final, CS 096/ });
  // Only the four fixed reasons, no free text, and Send waits for a choice.
  await expect(sheet.getByRole('radio')).toHaveCount(4);
  await expect(sheet.locator('textarea, input[type="text"]')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: S.contest.send })).toBeDisabled();
  await sheet.getByRole('radio', { name: S.contest.reasons.host_did_not_confirm }).check();
  await sheet.getByRole('button', { name: S.contest.send }).click();
  await expect(page.getByText('Your correction request for Final, CS 096 was sent.')).toBeVisible();
});

test('a moved shift offers Keep and ask, or Release, and release is not a late drop', async ({
  page,
}) => {
  await openApp(page, '/slots', ALL);
  const c = page.getByRole('article', { name: 'Midterm, CS 210' });
  await expect(
    c.getByText('was moved, and it now takes you over 20 hours this week'),
  ).toBeVisible();
  await expect(
    c.getByText('Releasing is not a drop and is never recorded as a late drop.', { exact: false }),
  ).toBeVisible();
  await c.getByRole('button', { name: S.overcap.moveRelease }).click();
  await expect(
    page.getByText('You released Midterm, CS 210. This is not recorded as a late drop.'),
  ).toBeVisible();
  await expect(c).toHaveCount(0);
});

test('keeping a moved shift runs the same reason, campus-job and confirmation steps', async ({
  page,
}) => {
  await openApp(page, '/slots', ALL);
  await page.getByRole('button', { name: S.overcap.moveKeep }).click();
  await page.getByLabel(S.overcap.reasons.other).check();
  await page.getByLabel(S.overcap.no, { exact: true }).check();
  await page.getByRole('button', { name: S.overcap.continue }).click();
  await page.getByLabel(S.overcap.confirmLabel).check();
  await page.getByRole('button', { name: S.overcap.send }).click();
  await expect(page.getByText('Request sent for Midterm, CS 210.', { exact: false })).toBeVisible();
});

test('a sent request can be cancelled, and that says the spot reopened', async ({ page }) => {
  await openApp(page, '/exams');
  await page.getByRole('button', { name: 'Claim a spot in Midterm 1, CS 150' }).click();
  await page.getByLabel(S.overcap.reasons.other).check();
  await page.getByLabel(S.overcap.no, { exact: true }).check();
  await page.getByRole('button', { name: S.overcap.continue }).click();
  await page.getByLabel(S.overcap.confirmLabel).check();
  await page.getByRole('button', { name: S.overcap.send }).click();
  await goTo(page, '/slots');
  await expect(
    page.getByText(S.slots.requested.split('{time}')[1] ?? '', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: S.overcap.withdraw }).click();
  await expect(
    page.getByText('Your request for Midterm 1, CS 150 was cancelled. The spot has reopened.'),
  ).toBeVisible();
});

test('the check-in screen tells people how to be marked present with no timer', async ({
  page,
}) => {
  await openApp(page, '/checkin');
  await expect(
    page.getByText('ask your professor to mark you present. There is no timer for that.'),
  ).toBeVisible();
});

test('sign-in shows the collection notice and links to the privacy, FERPA and accessibility pages', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText("Our servers' request logs record your IP address", { exact: false }),
  ).toBeVisible();
  await page.getByRole('link', { name: S.legal.ferpa }).click();
  await expect(
    page.getByText('Your hours, check-in and request records are education records.', {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole('link', { name: S.legal.back }).click();
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
  await page.getByRole('link', { name: S.legal.accessibility }).click();
  await expect(page.locator('h1')).toHaveText(S.legal.accessibility);
});

test('the pages are reachable from More once signed in, with a contact line', async ({ page }) => {
  await openApp(page, '/more');
  await page.getByRole('link', { name: S.legal.privacy }).click();
  await expect(page.locator('h1')).toHaveText(S.legal.privacy);
  await expect(
    page.getByText('Questions about your data: contact', { exact: false }).first(),
  ).toBeVisible();
});

test('nothing about the session is kept in web storage', async ({ page }) => {
  await openApp(page, '/exams');
  const stored = await page.evaluate(() => ({
    session: Object.keys(sessionStorage),
    local: Object.keys(localStorage).filter(
      (k) => !['scheduler.mode', 'scheduler.filter'].includes(k),
    ),
    idb: 'databases' in indexedDB,
  }));
  expect(stored.session).toEqual([]);
  expect(stored.local).toEqual([]);
});

for (const code of ['NOT_CONTESTABLE', 'WINDOW_CLOSED'] as const) {
  test(`[R-UX-049] a refused correction (${code}) shows its plain sentence`, async ({ page }) => {
    await openApp(page, '/slots', `${ALL}&mockFail=attendance.contest:${code}:1`);
    await page.getByRole('button', { name: S.slots.correct }).click();
    const sheet = page.getByRole('dialog', { name: /Ask for a correction/ });
    await sheet.getByRole('radio', { name: S.contest.reasons.was_present }).check();
    await sheet.getByRole('button', { name: S.contest.send }).click();
    await expect(page.getByRole('alert').filter({ hasText: S.errors[code] })).toBeVisible();
  });
}
