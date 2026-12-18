import { expect, test } from '@playwright/test';
import { goTo, openApp, S } from './helpers';

const BANNER = S.legal.draftBanner;

test('[R-UX-051] T-57: the draft banner shows on the sign-in notice and on every legal page', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(BANNER)).toHaveCount(1);
  for (const path of ['/privacy', '/ferpa', '/accessibility']) {
    await page.goto(`/#${path}`);
    // The page itself and the footer both carry it.
    await expect(page.getByRole('note').filter({ hasText: BANNER })).toHaveCount(2);
    await expect(page.locator('#main').getByRole('note')).toBeVisible();
  }
});

test('[R-UX-051] T-57: the draft banner is in the footer of every signed-in screen', async ({
  page,
}) => {
  await openApp(page, '/exams');
  for (const path of ['/exams', '/slots', '/hours', '/more']) {
    await goTo(page, path);
    await expect(page.locator('footer').getByText(BANNER)).toBeVisible();
  }
});

test('[R-UX-051] T-57: the university name comes from the organization, not from the copy file', async ({
  page,
}) => {
  await page.goto('/#/ferpa');
  await expect(page.getByText(/San Diego State University's annual FERPA notice/)).toBeVisible();
  await page.goto('/?mockOrg=default#/ferpa');
  await expect(page.getByText(/Example University's annual FERPA notice/)).toBeVisible();
  // The Legal-approved trial notice (S.trial) names the trial's university in so many words.
  expect(JSON.stringify({ ...S, trial: undefined })).not.toContain('San Diego State');
});
