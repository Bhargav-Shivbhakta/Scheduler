import { expect, test } from '@playwright/test';
import { failNext, goTo, S } from './helpers';
import { H, inMock, openHost, row, setVisible, toNextMinute } from './host-helpers';

type Rec = Record<string, unknown>;

test('[R-UX-060] the pinned card shows the exam, the close time with its zone, the minutes left and a row per ISA', async ({
  page,
}) => {
  await openHost(page);
  const card = page.getByRole('region', { name: 'Midterm 1, CS 150' });
  await expect(card).toBeVisible();
  await expect(card.getByText(/Check-in closes at \d{1,2}:\d{2} (AM|PM) P[SD]T\./)).toBeVisible();
  await expect(card.getByText(/\d+ min left/)).toBeVisible();
  for (const name of ['Ava Lee', 'Ben Ortiz', 'Cam Diaz'])
    await expect(row(page, name)).toContainText(H.status.assigned);
  await expect(
    page.getByRole('dialog', { name: /Check-in is open for CS 150 Midterm 1\./ }),
  ).toBeVisible();
});

test('[R-UX-060] the pop-up shows once per exam; Dismiss keeps the card', async ({ page }) => {
  await openHost(page);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.clock.runFor(30_000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Midterm 1, CS 150' })).toBeVisible();
});

test('[R-UX-060] check-in opens by itself: the card pins at start − 15 min with no tap', async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await inMock(page, (m) => {
    (m.host.events[0] as Rec)['startsAt'] = Date.now() + 15 * 60_000 + 20_000;
    (m.host.events[0] as Rec)['endsAt'] = Date.now() + 135 * 60_000;
  });
  await goTo(page, '/host');
  await expect(page.getByRole('region', { name: 'Midterm 1, CS 150' })).toHaveCount(0);
  await page.clock.runFor(25_000);
  await expect(page.getByRole('region', { name: 'Midterm 1, CS 150' })).toBeVisible();
  await expect(
    page.getByRole('dialog', { name: /Check-in is open for CS 150 Midterm 1\./ }),
  ).toBeVisible();
});

test('[R-UX-074] "+10 min" works once: it turns off and says "Extended once"; a second device gets the same sentence', async ({
  page,
}) => {
  await openHost(page);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  const extend = page.getByRole('button', { name: H.checkin.extendName });
  await expect(extend).toHaveText(H.checkin.extend);
  await extend.click();
  await expect(page.getByText(/Extended once\. Check-in now closes at/)).toBeVisible();
  await expect(extend).toBeDisabled();
});

test('[R-UX-074] a second device that tries to extend gets the same sentence and the button stays off', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockFail=attendance.extend:ALREADY_EXTENDED:1');
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  await page.getByRole('button', { name: H.checkin.extendName }).click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.ALREADY_EXTENDED);
  await expect(page.getByRole('button', { name: H.checkin.extendName })).toBeDisabled();
});

test('[R-UX-062] the code screen: QR and PIN together, PIN read digit by digit, QR hidden from readers', async ({
  page,
}) => {
  await openHost(page, '/host/checkin/h1');
  await expect(page.getByRole('region', { name: 'Code for Ava Lee' })).toBeVisible();
  await expect(
    page.getByRole('img', { name: /^Code for Ava Lee: \d \d \d, \d \d \d$/ }),
  ).toBeVisible();
  await expect(page.locator('svg.app-qr')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByText(H.code.hint.replace('{product}', 'Scheduler'))).toBeVisible();
  await expect(page.getByText(/New code in \d+ s/)).toBeVisible();
  await expect(page.locator('.app-code-live')).toHaveText('');
  await expect(page.getByRole('button', { name: H.code.nextIsa })).toBeEnabled();
});

test('[R-UX-062] arrow keys move between ISAs; the countdown is never announced, only "New code" on rotation', async ({
  page,
}) => {
  await openHost(page, '/host/checkin/h1');
  const digits = page.locator('.sc-code__digits');
  const first = await digits.innerText();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('region', { name: 'Code for Ben Ortiz' })).toBeVisible();
  // Each ISA has their own code (never one code for two people).
  expect(await digits.innerText()).not.toBe(first);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('region', { name: 'Code for Ava Lee' })).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(page.locator('.app-code-live')).toHaveText(/^(|New code)$/);
  await page.clock.runFor((await toNextMinute(page)) + 1_000);
  await expect(page.locator('.app-code-live')).toHaveText('New code');
  expect(await digits.innerText()).not.toBe(first);
});

test('[R-UX-061] the code rotates by itself and a failed refresh recovers: expired after the grace, never a dead code', async ({
  page,
}) => {
  await openHost(page, '/host/checkin/h1');
  await expect(page.locator('.sc-code__digits')).toBeVisible();
  await failNext(page, 'attendance.code', 'NETWORK', 4);
  await page.clock.runFor((await toNextMinute(page)) + 4_000);
  await expect(page.getByText(H.code.changing)).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(page.getByText(H.code.expired)).toBeVisible();
  await expect(page.locator('.sc-code__digits')).toHaveCount(0);
  await expect(page.locator('svg.app-qr')).toHaveCount(0);
  await page.getByRole('button', { name: H.code.refresh }).click();
  await expect(page.locator('.sc-code__digits')).toBeVisible();
  await expect(page.locator('.app-code-live')).toHaveText('New code');
});

test('[R-UX-061] sleep and wake: nothing is fetched while hidden, the code is blank, and it refetches on return', async ({
  page,
}) => {
  await openHost(page, '/host/checkin/h1');
  await expect(page.locator('.sc-code__digits')).toBeVisible();
  const before = await inMock(page, (m) => [
    m.host.codeCalls['orgs/o1/units/u1/events/h1']?.length,
    m.host.disclosures[0]?.views,
  ]);
  await setVisible(page, false);
  await expect(page.locator('.sc-code__digits')).toHaveCount(0);
  await page.clock.runFor(90_000);
  const during = await inMock(page, (m) => [
    m.host.codeCalls['orgs/o1/units/u1/events/h1']?.length,
    m.host.disclosures[0]?.views,
  ]);
  expect(during).toEqual(before);
  await setVisible(page, true);
  await expect(page.locator('.sc-code__digits')).toBeVisible();
});
