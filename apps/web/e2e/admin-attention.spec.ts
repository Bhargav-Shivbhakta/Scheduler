import { expect, test } from '@playwright/test';
import { A, mockState, openAs } from './admin-helpers';

test('[R-UX-086] Needs attention lists each kind with its exam, its ISA and an action that opens the record, and changes nothing by itself', async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/home');
  await expect(page.getByText(A.attention.intro)).toBeVisible();
  const shown = [
    A.attention.kinds.not_run,
    A.attention.kinds.unconfirmed,
    A.attention.kinds.contest,
    A.attention.kinds.over_limit,
    A.attention.kinds.over_cap,
    A.attention.kinds.hosts_pending,
  ];
  for (const k of shown) await expect(page.getByRole('heading', { name: k })).toBeVisible();
  const first = page.getByRole('listitem').filter({ hasText: A.attention.kinds.not_run });
  await expect(first).toContainText('Final, CS 096');
  await expect(first).toContainText('Casey Lark');
  // Every action is a link to the record, never a button that clears the item.
  await expect(page.getByRole('button', { name: /Confirm who was there|Review the/ })).toHaveCount(
    0,
  );
  await expect(first.getByRole('link', { name: A.attention.actions.not_run })).toHaveAttribute(
    'href',
    '#/admin/summary',
  );
  // Only an item older than 30 days says since when.
  await expect(page.getByText(/Open since /)).toHaveCount(1);
});

test("[R-UX-086] an item about the coordinator's own record is never listed, and the empty state appears when the server lists none", async ({
  page,
}) => {
  await openAs(page, 'coordinator', '/admin/home');
  await expect(page.getByText('The coordinator')).toHaveCount(0);
  await page.evaluate(() => {
    const m = (window as unknown as { __schedulerMock: { state: { admin: { attention: [] } } } })
      .__schedulerMock;
    m.state.admin.attention = [];
  });
  await page.goto('about:blank');
  await openAs(page, 'coordinator', '/admin/requests');
  await page.evaluate(() => {
    const m = (window as unknown as { __schedulerMock: { state: { admin: { attention: [] } } } })
      .__schedulerMock;
    m.state.admin.attention = [];
    window.location.hash = '#/admin/home';
  });
  await expect(page.getByText(A.attention.empty)).toBeVisible();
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

for (const [name, label, expected] of [
  ['the original ISA is recorded as having no check-in', A.walkin.recordAs, true],
  ['the original ISA is left alone', A.walkin.leave, false],
] as const) {
  test(`[R-UX-091] approving a walk-in where ${name} sends originalAbsent ${expected}, and nothing else changes`, async ({
    page,
  }) => {
    await openAs(page, 'coordinator', '/admin/requests');
    const group = page.getByRole('group', { name: 'For Casey Lark:' });
    await group.getByRole('radio', { name: label }).check();
    await page.getByRole('button', { name: A.walkin.approve }).first().click();
    await expect(page.getByRole('group', { name: 'For Casey Lark:' })).toHaveCount(0);
    const audit = await mockState(page, (a) => a['audit'] as string[]);
    expect(audit.filter((x) => x.startsWith('walkin.originalAbsent='))).toEqual([
      expect.stringMatching(new RegExp(`^walkin\\.originalAbsent=${expected}:`)),
    ]);
  });
}
