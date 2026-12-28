import { expect, test, type Page } from '@playwright/test';
import { openApp, S } from './helpers';

const signedIn = (page: Page) =>
  expect(page.getByRole('heading', { level: 1, name: S.exams.title })).toBeVisible();

test('[R-UX-043] P-44: an account on an active roster lands on its dashboard', async ({ page }) => {
  await openApp(page, '/exams', 'mockAccount=isa@example.edu');
  await signedIn(page);
});

test('[R-UX-043] P-44: a university account that is not on a roster sees the not-registered screen', async ({
  page,
}) => {
  await page.goto('/?mockAccount=new.person@example.edu');
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.getByText(S.signin.NOT_ON_ROSTER)).toBeVisible();
  await expect(page.getByRole('button', { name: S.signin.signOut })).toBeVisible();
  await expect(page.getByRole('navigation', { name: S.nav.label })).toHaveCount(0);
  await page.getByRole('button', { name: S.signin.signOut }).click();
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
});

test('[R-UX-043] P-44: two different unregistered accounts get exactly the same screen', async ({
  browser,
}) => {
  const texts: string[] = [];
  for (const account of ['first.person@example.edu', 'someone.else@example.edu']) {
    const page = await browser.newPage();
    await page.goto(`/?mockAccount=${account}`);
    await page.getByRole('button', { name: S.signin.button }).click();
    await expect(page.getByText(S.signin.NOT_ON_ROSTER)).toBeVisible();
    texts.push(await page.locator('body').innerText());
    expect(await page.content()).not.toContain(account);
    await page.close();
  }
  expect(texts[0]).toBe(texts[1]);
});

test('[R-UX-043] P-44: a personal account is told to use the official university account and can try again', async ({
  page,
}) => {
  await page.goto('/?mockAccount=sam@gmail.example');
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.getByText(S.signin.WRONG_ACCOUNT)).toBeVisible();
  await page.getByRole('button', { name: S.signin.signInAgain }).click();
  await expect(page.getByText(S.signin.WRONG_ACCOUNT)).toBeVisible();
  await expect(page.getByRole('button', { name: S.signin.signOut })).toHaveCount(0);
});

test('[R-UX-050] P-44: My slots says Changed, with the new details and a link to the change notice', async ({
  page,
}) => {
  await openApp(page, '/slots', 'mockScenario=changed');
  const c = page.getByRole('article', { name: 'Midterm, CS 108' });
  await expect(c.getByText(S.slots.changed, { exact: true })).toBeVisible();
  await expect(
    c.getByText('The time and room of this exam changed.', { exact: false }),
  ).toBeVisible();
  await expect(c.getByText('New details:', { exact: false })).toContainText(
    'Gateway Center · GMCS 405',
  );
  const link = c.getByRole('link', { name: 'See the change notice for Midterm, CS 108' });
  await expect(link).toHaveAttribute('href', /notices\/u1\/m1$/);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(
    page.getByRole('article', { name: 'Quiz, CS 107' }).getByText(S.slots.changed),
  ).toHaveCount(0);
});
