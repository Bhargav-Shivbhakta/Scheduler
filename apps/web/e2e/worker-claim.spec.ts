import { expect, test } from '@playwright/test';
import { card, claimIn, failNext, goTo, openApp, S } from './helpers';

test('a person on a roster signs in and sees open exams', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: S.signin.title, level: 1 })).toBeVisible();
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.getByRole('heading', { name: S.exams.title, level: 1 })).toBeVisible();
});

for (const failure of ['NOT_ON_ROSTER', 'ORG_INACTIVE', 'FAILED'] as const) {
  test(`sign-in refusal ${failure} shows its own sentence`, async ({ page }) => {
    await page.goto(`/?mockSignIn=${failure}`);
    await page.getByRole('button', { name: S.signin.button }).click();
    await expect(page.getByRole('alert')).toHaveText(S.signin[failure]);
    await expect(page.getByRole('button', { name: S.signin.button })).toBeEnabled();
  });
}

test('SESSION_EXPIRED from any call sends the person back to sign in with a sentence', async ({
  page,
}) => {
  await openApp(page);
  await failNext(page, 'slots.listMine', 'SESSION_EXPIRED');
  await goTo(page, '/slots');
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
  await expect(page.getByText(S.signin.expired)).toBeVisible();
});

test('inactivity ends the session and says why', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const raw = JSON.parse(sessionStorage.getItem('scheduler.mock.session') ?? '{}') as Record<
      string,
      number
    >;
    raw['lastActiveAt'] = Date.now() - 13 * 3_600_000;
    sessionStorage.setItem('scheduler.mock.session', JSON.stringify(raw));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText(S.signin.inactive)).toBeVisible();
});

test('sign out returns to the sign-in screen', async ({ page }) => {
  await openApp(page, '/more');
  await page.getByRole('button', { name: S.signin.signOut }).click();
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
});

test('[R-UX-002][R-CLM-024] a notification link claims in one tap with nothing typed', async ({
  page,
}) => {
  await openApp(page, '/exams/e1');
  await expect(card(page, 'Midterm 2, CS 160')).toBeVisible();
  await expect(card(page, 'Midterm, CS 210')).toHaveCount(0);
  await expect(page.locator('input:not([type=hidden]), textarea')).toHaveCount(0);
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You claimed Midterm 2, CS 160,' }),
  ).toBeVisible();
});

test('the claim button reads "Claim a spot" and a result says what was claimed', async ({
  page,
}) => {
  await openApp(page);
  await expect(page.getByRole('button', { name: /^Claim a spot/ })).toHaveCount(5);
  await expect(card(page, 'Midterm, CS 210').getByRole('button')).toHaveText('Claim a spot');
  await claimIn(page, 'Midterm, CS 210').click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You claimed Midterm, CS 210,' }),
  ).toBeVisible();
  await expect(card(page, 'Midterm, CS 210')).toHaveCount(0);
});

test('[R-UX-016] claiming and dropping need no typed text', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('input, textarea, select')).toHaveCount(0);
  await goTo(page, '/slots');
  await expect(page.getByRole('heading', { name: 'Quiz, CS 107' })).toBeVisible();
  await expect(page.locator('input, textarea, select')).toHaveCount(0);
});

test('[R-CLM-017] losing the race says so and shows similar open exams straight away', async ({
  page,
}) => {
  await openApp(page);
  await claimIn(page, 'Final, MATH 150').click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.SLOT_TAKEN);
  await expect(page.getByRole('heading', { name: S.exams.similarTitle })).toBeVisible();
  await expect(
    page.getByRole('region', { name: S.exams.similarTitle }).getByRole('article').first(),
  ).toBeVisible();
  await expect(card(page, 'Final, MATH 150')).toHaveCount(0);
});

test('an exam that clashes with a busy time shows its reason and cannot be claimed', async ({
  page,
}) => {
  await openApp(page);
  const quiz = card(page, 'Quiz 3, STAT 119');
  await expect(quiz.getByText(S.errors.reasons.TIME_CONFLICT)).toBeVisible();
  await expect(quiz.getByRole('button')).toBeDisabled();
});

test('claiming a spot already held returns it without an error', async ({ page }) => {
  await openApp(page);
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('status').filter({ hasText: 'You claimed' })).toBeVisible();
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You already hold a spot in Midterm 2, CS 160,' }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an exam from a stale link says it is not open any more', async ({ page }) => {
  await openApp(page, '/exams/zzz');
  await expect(page.getByText(S.exams.notFound)).toBeVisible();
  await page.getByRole('link', { name: S.exams.back }).click();
  await expect(card(page, 'Midterm 2, CS 160')).toBeVisible();
});

test('BUSY_RETRY is retried twice on its own, then asks the person to try again', async ({
  page,
}) => {
  await openApp(page);
  await failNext(page, 'slots.claim', 'BUSY_RETRY', 3);
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.BUSY_RETRY, { timeout: 15_000 });
  await expect(claimIn(page, 'Midterm 2, CS 160')).toBeEnabled();
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('status').filter({ hasText: 'You claimed' })).toBeVisible();
});

test('one BUSY_RETRY is absorbed by the automatic retry', async ({ page }) => {
  await openApp(page);
  await failNext(page, 'slots.claim', 'BUSY_RETRY', 1);
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('status').filter({ hasText: 'You claimed' })).toBeVisible({
    timeout: 10_000,
  });
});

test('RATE_LIMITED says how long to wait', async ({ page }) => {
  await openApp(page);
  await failNext(page, 'slots.claim', 'RATE_LIMITED');
  await claimIn(page, 'Midterm 2, CS 160').click();
  await expect(page.getByRole('alert')).toHaveText(
    `${S.errors.RATE_LIMITED} Try again in 3 seconds.`,
  );
});
