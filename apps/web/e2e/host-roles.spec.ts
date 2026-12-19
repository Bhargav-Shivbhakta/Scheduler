import { expect, test } from '@playwright/test';
import { goTo, openApp, S } from './helpers';
import { H, inMock, openHost, setVisible } from './host-helpers';

test('[R-UX-067] a person with both roles can switch views, and the last view is where they start', async ({
  page,
}) => {
  await openApp(page, '/more', 'mockRole=both');
  await page.locator('#main').getByRole('button', { name: H.role.host }).click();
  await expect(page).toHaveURL(/#\/host$/);
  await expect(page.getByRole('link', { name: 'My exams' })).toBeVisible();
  await goTo(page, '/host/more');
  await expect(page.locator('#main').getByRole('button', { name: H.role.host })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('#main').getByRole('button', { name: H.role.isa }).click();
  await expect(page).toHaveURL(/#\/exams$/);
  await expect(page.getByRole('link', { name: S.nav.slots })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).not.toContain(
    'scheduler.code',
  );
  expect(await page.evaluate(() => localStorage.getItem('scheduler.lastRole'))).toBe('worker');
});

test('[R-UX-067] the app starts on the role used last', async ({ page }) => {
  await openApp(page, '/more', 'mockRole=both');
  await page.locator('#main').getByRole('button', { name: H.role.host }).click();
  await page.goto('/?mockRole=both');
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page).toHaveURL(/#\/host$/);
});

test('[R-UX-067] the role switcher is in the sidebar on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await openApp(page, '/exams', 'mockRole=both');
  await expect(page.locator('aside').getByRole('button', { name: H.role.host })).toBeVisible();
});

test('[R-UX-067] a professor-only account starts on Home and has no ISA screens', async ({
  page,
}) => {
  await openHost(page, '/exams');
  await expect(page).toHaveURL(/#\/host$/);
  await expect(page.getByRole('link', { name: S.nav.slots })).toHaveCount(0);
  await expect(page.getByRole('button', { name: H.role.host })).toHaveCount(0);
});

test('[R-UX-067] an ISA-only account cannot open any #/host route: it gets the denied state', async ({
  page,
}) => {
  for (const hash of [
    '/host',
    '/host/exams',
    '/host/exams/h1',
    '/host/checkin/h1',
    '/host/prefs',
  ]) {
    await openApp(page, hash);
    await expect(page.getByText(H.state.noAccess)).toBeVisible();
    await expect(page.getByText('Midterm 1, CS 150')).toHaveCount(0);
    await page.goto('about:blank');
  }
});

test('[R-UX-070] a trial organization shows the trial banner on every screen and the editor note above Save', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockTrial=1');
  for (const hash of ['/host', '/host/exams', '/host/more', '/host/prefs', '/host/checkin/h1']) {
    await goTo(page, hash);
    await expect(page.getByText(S.trial.banner)).toBeVisible();
    await expect(page.getByText(S.legal.draftBanner)).toBeVisible();
  }
  await goTo(page, '/host/exams');
  await page.getByRole('button', { name: 'Post an exam: CS 150' }).click();
  await expect(page.getByRole('dialog').getByText(S.trial.editorNote)).toBeVisible();
  await expect(page.getByRole('dialog').getByText(S.trial.editorNote)).toBeVisible();
});

test('[R-UX-070] outside a trial there is no trial banner and no editor note', async ({ page }) => {
  await openHost(page, '/host/exams');
  await expect(page.getByText(S.trial.banner)).toHaveCount(0);
  await page.getByRole('button', { name: 'Post an exam: CS 150' }).click();
  await expect(page.getByText(S.trial.editorNote)).toHaveCount(0);
});

test('[R-UX-067] More links the privacy pages and the accessibility line, and signs out', async ({
  page,
}) => {
  await openHost(page, '/host/more');
  await expect(page.getByRole('link', { name: S.legal.accessibility })).toBeVisible();
  await expect(
    page.getByText(/^Accessibility: we are working to meet WCAG 2\.1 AA\./),
  ).toBeVisible();
  await expect(page.getByText(/conform|compliant|meets WCAG/i)).toHaveCount(0);
  await page.getByRole('button', { name: S.signin.signOut }).click();
  await expect(page.getByRole('button', { name: S.signin.button })).toBeVisible();
});

test('[R-UX-073] the audited host view is polled about every 15 s while visible, and not at all while hidden', async ({
  page,
}) => {
  await openHost(page);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  const views = () => inMock(page, (m) => m.host.disclosures[0]?.views ?? 0);
  const start = await views();
  await page.clock.runFor(61_000);
  const visibleViews = (await views()) - start;
  expect(visibleViews).toBeGreaterThanOrEqual(3);
  expect(visibleViews).toBeLessThanOrEqual(5);
  await setVisible(page, false);
  const hiddenFrom = await views();
  await page.clock.runFor(120_000);
  expect(await views()).toBe(hiddenFrom);
});

test('[R-UX-073] a code is never in the address, web storage or the console', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await openHost(page, '/host/checkin/h1');
  const digits = (await page.locator('.sc-code__digits').innerText()).replace(/\D/g, '');
  expect(digits).toHaveLength(6);
  expect(page.url()).not.toContain(digits);
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(stored).not.toContain(digits);
  expect(await page.evaluate(async () => (await indexedDB.databases?.())?.length ?? 0)).toBe(0);
  expect(logs.join(' ')).not.toContain(digits);
});

test('[R-UX-076] a device in another time zone sees the organization\'s time and a "your time" line', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'Asia/Kolkata' });
  const page = await context.newPage();
  await openHost(page);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  const card = page.getByRole('region', { name: 'Midterm 1, CS 150' });
  await expect(card.getByText(/Check-in closes at \d{1,2}:\d{2} (AM|PM) PST\./)).toBeVisible();
  await expect(card.getByText(/\d{1,2}:\d{2} (AM|PM) your time/)).toBeVisible();
  await context.close();
});

test('[R-UX-076] a device in the same zone has no second line; a device clock 5 minutes fast changes nothing', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockSkew=300000');
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  const card = page.getByRole('region', { name: 'Midterm 1, CS 150' });
  await expect(card.getByText(/your time/)).toHaveCount(0);
  await expect(card.getByText(/^Check-in closes at/)).toBeVisible();
  await expect(card.getByText(/(1[5-9]|20) min left/)).toBeVisible();
});

test("[R-UX-071] offline: the banner and each screen's own line show; Mark present, walk-in and +10 min are off with a sentence", async ({
  page,
  context,
}) => {
  await openHost(page);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  await context.setOffline(true);
  await expect(page.getByText(S.app.offline)).toBeVisible();
  await expect(page.getByText(H.checkin.offlineLine)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mark present: Ava Lee/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: H.walkin.button })).toBeDisabled();
  await expect(page.getByRole('button', { name: H.checkin.extendName })).toBeDisabled();
  await goTo(page, '/host/checkin/h1');
  await expect(
    page.getByText(
      /^You're offline, so codes can't refresh\. Mark present also needs a connection\. You can mark people present until/,
    ),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/^You're offline, so codes/)).toHaveCount(0);
});

test('[R-UX-071] offline, the not-run answers and the exam editor cannot be saved', async ({
  page,
  context,
}) => {
  await openHost(page, '/host', 'mockScenario=hostNotRun');
  await context.setOffline(true);
  await expect(page.getByRole('button', { name: H.notRun.open })).toBeDisabled();
  await expect(page.getByText(H.notRun.offline)).toBeVisible();
  await goTo(page, '/host/exams');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Post an exam: CS 150' }).click();
  await context.setOffline(true);
  const sheet = page.getByRole('dialog', { name: H.editor.titlePost });
  await expect(sheet.getByRole('button', { name: H.editor.save })).toBeDisabled();
  await expect(sheet.getByText(H.state.offline)).toBeVisible();
});
