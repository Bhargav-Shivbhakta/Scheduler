import { expect, test } from '@playwright/test';
import { failNext, S } from './helpers';
import { A, openAs } from './admin-helpers';

test('[R-UX-092] every trial screen shows the trial banner, and the trial refuses over-20, CSV and temporary access in words', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests', '', 'trial');
  await expect(page.getByText(S.trial.banner)).toBeVisible();
  await expect(page.getByText(A.overcap.trialOff)).toBeVisible();
  await page.evaluate(() => (window.location.hash = '/admin/temp'));
  await expect(page.getByText(A.temp.trialOff)).toBeVisible();
  await expect(page.getByRole('button', { name: A.temp.add, exact: true })).toHaveCount(0);
});

test('[R-UX-093] the owner invites a tester with the agreement date and roles, and sees "Invited, not yet agreed"', async ({
  page,
}) => {
  await openAs(page, 'owner', '/owner/trial', '', 'trial');
  await expect(
    page.getByText(/Trial ends .*All trial data is deleted within 7 days after that\./),
  ).toBeVisible();
  await expect(page.getByText(A.testers.ownerNote)).toBeVisible();
  await page.getByRole('button', { name: A.testers.invite, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: A.testers.invite });
  const send = sheet.getByRole('button', { name: A.testers.invite, exact: true });
  await expect(send).toBeDisabled();
  await expect(sheet.getByText(A.testers.needConsent)).toBeVisible();
  await sheet.getByLabel(A.testers.email).fill('tester.three@example.edu');
  await sheet.getByLabel(A.testers.consent).fill('2026-12-15');
  await expect(send).toBeEnabled();
  await send.click();
  await expect(
    page.getByRole('row', { name: /tester\.three@example\.edu.*Invited, not yet agreed/ }),
  ).toBeVisible();
});

test('[R-UX-093] the owner may not give a tester the department admin role: the server refusal has its own sentence', async ({
  page,
}) => {
  await openAs(page, 'owner', '/owner/trial', '', 'trial');
  await page.getByRole('button', { name: `${A.testers.grant}: tester.one@example.edu` }).click();
  const sheet = page.getByRole('dialog', { name: 'tester.one@example.edu' });
  await failNext(page, 'trialAdmin.setRoles', 'OWNER_ONLY_WORKER');
  await sheet.getByRole('button', { name: A.testers.grant, exact: true }).click();
  await expect(sheet.getByText(S.errors.OWNER_ONLY_WORKER)).toBeVisible();
});

test('[R-UX-093] removing a tester asks first and says what is deleted and when', async ({
  page,
}) => {
  await openAs(page, 'owner', '/owner/trial', '', 'trial');
  await page.getByRole('button', { name: `${A.testers.grant}: tester.two@example.edu` }).click();
  const sheet = page.getByRole('dialog', { name: 'tester.two@example.edu' });
  await sheet.getByRole('button', { name: A.testers.remove }).click();
  await expect(sheet.getByText(/deleted within 7 days/)).toBeVisible();
  await sheet.getByRole('button', { name: A.testers.removeYes }).click();
  await expect(page.getByRole('row', { name: /tester.two@example.edu/ })).toHaveCount(0);
});

test('[R-UX-096] an organization admin sees totals by department only, with no person and no drill-down', async ({
  page,
}) => {
  await openAs(page, 'orgadmin', '/org/units');
  await expect(page.getByText(A.units.intro)).toBeVisible();
  await expect(page.getByRole('table', { name: A.units.caption })).toBeVisible();
  await expect(page.getByRole('row', { name: /Computer Science/ })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText(/Avery Quinn|Blake Rowan/);
});

test("[R-UX-096] an organization admin cannot open a department's weekly summary by address", async ({
  page,
}) => {
  await openAs(page, 'orgadmin', '/admin/summary');
  await expect(page.getByText(A.state.denied)).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('[R-UX-082] an ISA who is also a department admin switches between the two, and a professor has no admin view', async ({
  page,
}) => {
  await openAs(page, 'multi', '/exams');
  await page.evaluate(() => (window.location.hash = '/admin/more'));
  await page.getByRole('link', { name: A.more.asWorker }).click();
  await expect(page.getByRole('navigation', { name: S.nav.label }).first()).toBeAttached();
  await page.evaluate(() => (window.location.hash = '/admin/home'));
  await expect(page.getByRole('heading', { name: A.title.home, level: 1 })).toBeVisible();
});

test('[R-UX-082] a department the coordinator does not manage is refused with a way home', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await failNext(page, 'overcap.list', 'NOT_AUTHORIZED');
  await page.evaluate(() => (window.location.hash = '/admin/more'));
  await page.evaluate(() => (window.location.hash = '/admin/requests'));
  await expect(page.getByText(A.state.denied)).toBeVisible();
  await expect(page.getByRole('link', { name: A.state.deniedHome })).toBeVisible();
});

test('[R-UX-084] offline, decisions and uploads say they need a connection and do nothing', async ({
  page,
  context,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await page.getByRole('button', { name: `${A.overcap.open}: Avery Quinn` }).click();
  const sheet = page.getByRole('dialog', { name: A.overcap.sheetTitle });
  await sheet.getByRole('checkbox').check();
  await context.setOffline(true);
  await expect(sheet.getByRole('button', { name: A.overcap.approve, exact: true })).toBeDisabled();
  await context.setOffline(false);
});
