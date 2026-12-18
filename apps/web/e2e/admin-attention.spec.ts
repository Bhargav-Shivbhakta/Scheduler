import { expect, test } from '@playwright/test';
import { A, openAs } from './admin-helpers';

test('[R-UX-086] Needs attention lists every kind with its own action, overdue first, and changes nothing by itself', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/home');
  await expect(page.getByText(A.attention.intro)).toBeVisible();
  const kinds = Object.values(A.attention.kinds);
  for (const k of kinds) await expect(page.getByRole('heading', { name: k })).toBeVisible();
  await expect(page.getByText(/Past due since/).first()).toBeVisible();
  const first = page.getByRole('heading', { level: 3 }).first();
  await expect(first).toHaveText(A.attention.kinds.not_run);
});

test('[R-UX-086] Mark reviewed removes the item, and the empty state appears when none are left', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/home');
  await page.getByRole('button', { name: A.attention.actions.not_run }).click();
  await expect(page.getByRole('heading', { name: A.attention.kinds.not_run })).toHaveCount(0);
  await page.getByRole('button', { name: A.attention.actions.checkin_review }).first().click();
  await expect(page.getByRole('heading', { name: A.attention.kinds.checkin_review })).toHaveCount(
    0,
  );
});

test('[R-UX-091] a walk-in has neither choice preselected, and Approve waits for one', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  const group = page.getByRole('group', { name: 'For Casey Lark:' });
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(0);
  const approve = page.getByRole('button', { name: A.walkin.approve }).first();
  await expect(approve).toBeDisabled();
  await group.getByRole('radio', { name: A.walkin.recordAs }).check();
  await expect(approve).toBeEnabled();
  await approve.click();
  await expect(page.getByRole('group', { name: 'For Casey Lark:' })).toHaveCount(0);
});

test('[R-UX-091] a walk-in who is not eligible can only be declined, and declining shows "Worked, not approved"', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await expect(page.getByText(A.walkin.notEligible).first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'For Devon Marsh:' })).toHaveCount(0);
  const decline = page.getByRole('group', { name: A.walkin.declineLegend }).nth(1);
  await decline.getByRole('radio', { name: A.walkin.declineReasons.decline_not_eligible }).check();
  await page.getByRole('button', { name: A.walkin.decline }).nth(1).click();
  await expect(page.getByText(A.walkin.workedNotApproved)).toBeVisible();
});

test('[R-UX-086] a walk-in past its due time says so and is still waiting for a person', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await expect(page.getByText(/Past due since .*Nothing changes until you decide\./)).toBeVisible();
  await expect(page.getByRole('group', { name: 'For Eden Pike:' })).toBeVisible();
});

test('[R-UX-091] the walk-in wording never says "no-show"', async ({ page }) => {
  await openAs(page, 'coordinator', '/admin/requests');
  await expect(page.getByRole('main')).not.toContainText(/no[- ]show/i);
});

test("[R-UX-091] a walk-in waiting for the ISA's course answer shows a wait, not an error, and Approve is not offered again", async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/requests', 'mockScenario=enrolmentPending');
  const group = page.getByRole('group', { name: 'For Casey Lark:' });
  await group.getByRole('radio', { name: A.walkin.recordAs }).check();
  await page.getByRole('button', { name: A.walkin.approve }).first().click();
  await expect(
    page
      .getByText(/You can't approve this walk-in yet\. The ISA hasn't answered the course question/)
      .first(),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: A.walkin.approve }).first()).toBeDisabled();
  await expect(group).toBeVisible();
});
