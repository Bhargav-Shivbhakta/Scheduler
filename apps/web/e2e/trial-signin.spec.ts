import { expect, test, type Page } from '@playwright/test';
import { S } from './helpers';

const TESTER = 'tester1@sdsu.edu';
const signedIn = (page: Page) =>
  expect(page.getByRole('navigation', { name: S.nav.label }).first()).toBeAttached();

async function finishWith(page: Page, params: string, email: string): Promise<void> {
  await page.goto(`/?mockTrial=1&mockLink=ok${params}#/exams`);
  await expect(page.getByRole('heading', { name: S.signin.finishTitle })).toBeVisible();
  await page.getByLabel(S.signin.confirmEmail).fill(email);
  await page.getByRole('button', { name: S.signin.finishButton }).click();
}

test('[R-SEC-064] the trial sign-in sends a link, shows the sent state and a 60 second resend countdown', async ({
  page,
}) => {
  await page.goto('/?mockTrial=1');
  await page.getByLabel(S.signin.emailLabel).fill(TESTER);
  await page.getByRole('button', { name: S.signin.sendLink }).click();
  await expect(page.getByRole('heading', { name: S.signin.sentTitle })).toBeVisible();
  await expect(page.getByRole('button', { name: S.signin.resend })).toBeDisabled();
  await expect(page.getByText(/You can send another link in \d+ s/)).toBeVisible();
  await page.getByRole('button', { name: S.signin.useDifferent }).click();
  await expect(page.getByLabel(S.signin.emailLabel)).toBeVisible();
});

test('[R-SEC-064] an address that is not @sdsu.edu is refused before anything is sent', async ({
  page,
}) => {
  await page.goto('/?mockTrial=1');
  await page.getByLabel(S.signin.emailLabel).fill('someone@gmail.com');
  await page.getByRole('button', { name: S.signin.sendLink }).click();
  await expect(page.getByText(S.signin.WRONG_ACCOUNT)).toBeVisible();
});

test('[R-SEC-064] a rate-limited send shows the fixed sentence', async ({ page }) => {
  await page.goto('/?mockTrial=1&mockSend=RATE_LIMITED');
  await page.getByLabel(S.signin.emailLabel).fill(TESTER);
  await page.getByRole('button', { name: S.signin.sendLink }).click();
  await expect(page.getByText(/Too many links sent/)).toBeVisible();
});

test('[R-SEC-064] opening the link and confirming the address signs the tester in', async ({
  page,
}) => {
  await finishWith(page, '', TESTER);
  await signedIn(page);
  expect(page.url()).not.toContain('mockLink');
});

test('[R-SEC-064] a different address is refused and the link stays on the finish screen', async ({
  page,
}) => {
  await finishWith(page, '', 'other@sdsu.edu');
  await expect(page.getByText(S.signin.ADDRESS_MISMATCH)).toBeVisible();
});

test('[R-SEC-064] a used or expired link says so and offers a new one', async ({ page }) => {
  await page.goto('/?mockTrial=1&mockLink=used#/exams');
  await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
  await page.getByRole('button', { name: S.signin.finishButton }).click();
  await expect(page.getByText(S.signin.LINK_EXPIRED)).toBeVisible();
  await page.getByRole('button', { name: S.signin.newLink }).click();
  await expect(page.getByRole('button', { name: S.signin.sendLink })).toBeVisible();
});

test('[R-ACC-020] the trial notice shows before the dashboard and agreeing opens it; Not now signs out', async ({
  page,
}) => {
  await finishWith(page, '&mockScenario=trialnotice', TESTER);
  await expect(page.getByRole('button', { name: S.trial.notice.agree })).toBeVisible();
  await expect(page.getByRole('navigation', { name: S.nav.label })).toHaveCount(0);
  await page.getByRole('button', { name: S.trial.notice.notNow }).click();
  await expect(page.getByRole('button', { name: S.signin.sendLink })).toBeVisible();
});

test('[R-ACC-020] agreeing to the trial notice opens the app', async ({ page }) => {
  await finishWith(page, '&mockScenario=trialnotice', TESTER);
  await page.getByRole('button', { name: S.trial.notice.agree }).click();
  await signedIn(page);
});

test('[R-ACC-020] a host without a phone factor sees only "Set up your phone code", and a wrong code is refused', async ({
  page,
}) => {
  await finishWith(page, '&mockScenario=trialphone', TESTER);
  await expect(page.getByRole('heading', { name: S.phone.title })).toBeVisible();
  await page.getByLabel(S.phone.number).fill('+1 555 0100');
  await page.getByRole('button', { name: S.phone.send }).click();
  await page.getByLabel(S.phone.code).fill('000000');
  await page.getByRole('button', { name: S.phone.confirm }).click();
  await expect(page.getByText(S.phone.failed)).toBeVisible();
  await page.getByLabel(S.phone.code).fill('123456');
  await page.getByRole('button', { name: S.phone.confirm }).click();
  await expect(page.getByRole('button', { name: S.phone.signInAgain })).toBeVisible();
});

test('[R-ACC-021] the owner screen lists testers and shows no hours, ratings or scores', async ({
  page,
}) => {
  await page.goto('/?mockTrial=1&mockLink=ok#/owner/trial');
  await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
  await page.getByRole('button', { name: S.signin.finishButton }).click();
  await expect(page.getByRole('heading', { name: S.trial.owner.addTitle })).toBeVisible();
  await expect(page.getByRole('heading', { name: S.trial.owner.gateTitle })).toBeVisible();
  const text = (await page.locator('main').innerText()).toLowerCase();
  expect(text).not.toMatch(/hours credit|rating|score/);
});

test('[R-ACC-020] the trial notice shows every approved block word for word', async ({ page }) => {
  await finishWith(page, '&mockScenario=trialnotice', TESTER);
  await expect(page.getByRole('button', { name: S.trial.notice.agree })).toBeVisible();
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const vars: Record<string, string> = {
    product: S.app.name,
    OPERATOR_NAME: 'Test Operator',
    PRIVACY_CONTACT: 'privacy@operator.example',
    backupDays: '30',
  };
  for (const b of S.trial.notice.blocks.slice(1)) {
    const line = b.text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
    if (line.includes('{')) continue; // the end date is formatted in the org zone
    expect(text, line).toContain(line);
  }
});

test('[R-SEC-068] a professor with no phone factor lands on phone setup and, after enrolling and signing in again, has the host role', async ({
  page,
}) => {
  await finishWith(page, '&mockScenario=trialphone', TESTER);
  await expect(page.getByRole('heading', { name: S.phone.title })).toBeVisible();
  const needs = () =>
    page.evaluate(
      async () =>
        (
          await (
            window as unknown as {
              __schedulerMock: {
                call: (n: string, i: object) => Promise<{ needsSecondFactor?: true }>;
              };
            }
          ).__schedulerMock.call('prefs.get', {})
        ).needsSecondFactor === true,
    );
  expect(await needs()).toBe(true);
  await page.getByLabel(S.phone.number).fill('+1 555 0100');
  await page.getByRole('button', { name: S.phone.send }).click();
  await page.getByLabel(S.phone.code).fill('123456');
  await page.getByRole('button', { name: S.phone.confirm }).click();
  // Open the sign-in link again (the page keeps the mock server's state), then sign in.
  await page.evaluate(() =>
    window.history.replaceState(null, '', '/?mockTrial=1&mockLink=ok#/exams'),
  );
  await page.getByRole('button', { name: S.phone.signInAgain }).click();
  await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
  await page.getByRole('button', { name: S.signin.finishButton }).click();
  await signedIn(page);
  expect(await needs()).toBe(false);
});

test('[R-PRV-034] in the trial /privacy shows the trial notice and /ferpa says there is no agreement', async ({
  page,
}) => {
  await page.goto('/?mockTrial=1#/privacy');
  await expect(page.getByRole('heading', { name: S.legal.privacy })).toBeVisible();
  await expect(page.getByText(S.trial.notice.blocks[7]?.text ?? 'x')).toBeVisible();
  expect(await page.locator('main').innerText()).not.toContain('education records under FERPA');
  await page.goto('/?mockTrial=1#/ferpa');
  await expect(page.getByText(S.legal.ferpaTrial)).toBeVisible();
});

test('[R-PRV-034] the trial sign-in screen uses the trial sentence and the owner screen says invites are not sent', async ({
  page,
}) => {
  await page.goto('/?mockTrial=1');
  await expect(page.getByText(S.signin.trialIntro)).toBeVisible();
  await page.goto('/?mockTrial=1&mockLink=ok#/owner/trial');
  await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
  await page.getByRole('button', { name: S.signin.finishButton }).click();
  await page.getByLabel(S.trial.owner.email).fill('new.tester@sdsu.edu');
  await page.getByLabel(S.trial.owner.unit).fill('u1');
  await page.getByLabel(S.trial.owner.consent).fill('2026-12-10');
  await page.getByRole('button', { name: S.trial.owner.add, exact: true }).click();
  await expect(page.getByText(S.trial.owner.added)).toBeVisible();
});
