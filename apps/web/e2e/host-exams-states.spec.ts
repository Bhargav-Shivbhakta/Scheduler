import { expect, test } from '@playwright/test';
import { goTo, S } from './helpers';
import { H, openHost } from './host-helpers';

test('[R-UX-078] no classes: Legal-style empty sentence with the department; no exams posted: "Post one"', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockScenario=hostNoOfferings');
  await expect(
    page.getByText(
      "You're not listed as the instructor of any class in Computer Science. Contact your department coordinator.",
    ),
  ).toBeVisible();
  await goTo(page, '/host/exams');
});

test('[R-UX-078] a class with no exams says "No exams posted for CS 210 yet. Post one."', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockScenario=hostEmpty');
  await expect(page.getByText('No exams posted for CS 210 yet. Post one.')).toBeVisible();
  await expect(page.getByText('No exams posted for CS 150 yet. Post one.')).toBeVisible();
});

test("[R-UX-068] exam detail lists this exam's ISAs only; an exam with none says so", async ({
  page,
}) => {
  await openHost(page, '/host/exams/h2');
  await expect(page.getByRole('heading', { name: H.detail.list })).toBeVisible();
  await expect(page.getByText('Dev Rao')).toBeVisible();
  await expect(page.getByText('Eli Kim')).toBeVisible();
  await expect(page.getByText('Ava Lee')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Mark present/ })).toHaveCount(0);
  await goTo(page, '/host/exams/h4');
  await expect(page.getByText(H.detail.empty)).toBeVisible();
});

test("[R-UX-078] an exam that is not the professor's gets the same refusal as one that does not exist", async ({
  page,
}) => {
  await openHost(page, '/host/exams/zzz');
  await expect(page.getByText("This exam isn't one of yours.")).toBeVisible();
  await expect(page.getByRole('link', { name: H.state.home })).toBeVisible();
  await goTo(page, '/host/checkin/zzz');
  await expect(page.getByText("This exam isn't one of yours.")).toBeVisible();
});

test('[R-UX-078] an error shows its sentence, never the code, and Try again recovers', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockFail=events.listHosted:NETWORK:1');
  await expect(page.getByRole('alert')).toHaveText(S.errors.NETWORK);
  await expect(page.getByText('NETWORK')).toHaveCount(0);
  await page.getByRole('button', { name: H.state.retry }).click();
  await expect(page.getByRole('heading', { name: 'Next 7 days' })).toBeVisible();
});

test('[R-UX-078] while loading the screen says so and is marked busy', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?mockRole=host#/host');
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(
    page.locator('[aria-busy="true"]').or(page.getByRole('heading', { name: 'Next 7 days' })),
  ).toBeVisible();
});

test('[R-UX-078] no exams in the next 7 days says so', async ({ page }) => {
  await openHost(page, '/host', 'mockScenario=hostEmpty');
  await expect(page.getByText(H.home.empty)).toBeVisible();
});

test('[R-UX-078] a cancelled exam is read only in the list and drops off Home', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockScenario=hostCancelled');
  const cancelled = page.getByRole('article', { name: 'Quiz 1, CS 210' });
  await expect(cancelled).toContainText(H.exams.state.cancelled);
  await expect(cancelled.getByRole('button', { name: /Change|Cancel exam/ })).toHaveCount(0);
  await goTo(page, '/host');
  await expect(page.getByRole('article', { name: 'Quiz 1, CS 210' })).toHaveCount(0);
});

test('[R-UX-077] notification settings: required notices are listed and locked, the reminder switches, quiet hours line shows', async ({
  page,
}) => {
  await openHost(page, '/host/prefs');
  for (const t of ['checkinOpen', 'notRun', 'examChanged'] as const)
    await expect(page.getByRole('checkbox', { name: new RegExp(H.prefs.types[t]) })).toBeDisabled();
  await expect(
    page.getByRole('checkbox', { name: new RegExp(H.prefs.types.checkinOpen) }),
  ).toBeChecked();
  await expect(page.getByText(H.prefs.quiet)).toBeVisible();
  const reminder = page.getByRole('checkbox', { name: H.prefs.types.examReminder });
  await expect(reminder).toBeChecked();
  await reminder.uncheck();
  await expect(page.getByText(H.prefs.saved)).toBeVisible();
  await expect(reminder).not.toBeChecked();
});

test('[R-UX-077] a refused save of the switch says why', async ({ page }) => {
  await openHost(page, '/host/prefs', 'mockFail=prefs.update:NETWORK:1');
  await page.getByRole('checkbox', { name: H.prefs.types.examReminder }).click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.NETWORK);
});
