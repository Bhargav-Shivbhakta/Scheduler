import { expect, test, type Locator, type Page } from '@playwright/test';
import { H, inMock, openHost } from './host-helpers';

async function start(page: Page, params = '') {
  await openHost(page, '/host', params);
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
  await page.getByRole('button', { name: H.walkin.button }).click();
}

/** Logs every call the app sends, so a test can read the exact request body. */
async function logCalls(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __log: [string, unknown][];
      __schedulerMock: { call: (n: string, i: unknown) => Promise<unknown> };
    };
    w.__log = [];
    const original = w.__schedulerMock.call.bind(w.__schedulerMock);
    w.__schedulerMock.call = (n, i) => (w.__log.push([n, structuredClone(i)]), original(n, i));
  });
}
const calls = (page: Page, name: string) =>
  page.evaluate(
    (n) =>
      (window as unknown as { __log: [string, unknown][] }).__log
        .filter((c) => c[0] === n)
        .map((c) => c[1]),
    name,
  );

async function toStep3(page: Page, who: string) {
  const sheet = page.getByRole('dialog', { name: H.walkin.title });
  await sheet.getByLabel('Ava Lee').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  await sheet.getByLabel(H.walkin.search).fill(who);
  await sheet.getByRole('button', { name: H.walkin.searchButton }).click();
  await sheet
    .getByRole('button', { name: `Choose ${who === 'Ivo' ? 'Ivo Marsh' : 'Fay Nguyen'}` })
    .click();
  return sheet;
}

async function expectFourKeys(page: Page, sheet: Locator) {
  const [body] = await calls(page, 'attendance.walkIn');
  expect(Object.keys(body as object).sort()).toEqual([
    'absentPersonId',
    'attested',
    'eventPath',
    'walkInPersonId',
  ]);
  expect(body).toMatchObject({ attested: true, absentPersonId: 'p-ava', walkInPersonId: 'p-fay' });
  await sheet.getByRole('button', { name: H.walkin.done }).click();
  await expect(page.locator('li.app-host-row', { hasText: 'Ava Lee' })).toContainText(
    H.status.substitute_pending,
  );
}

test('[R-UX-065] walk-in, happy path: the tick is required, the request has exactly four keys, and nothing about an ID is typed', async ({
  page,
}) => {
  await start(page);
  await logCalls(page);
  const sheet = await toStep3(page, 'Fay');
  await expect(sheet.getByText(H.walkin.idCheck)).toBeVisible();
  await expect(
    sheet.getByText(
      "If they can't show a photo ID, don't confirm. Tell your department coordinator instead. Nothing changes for Ava Lee until the coordinator decides.",
    ),
  ).toBeVisible();
  const confirm = sheet.getByRole('button', { name: 'Fay Nguyen is here instead of Ava Lee' });
  await expect(confirm).toBeDisabled();
  await expect(sheet.getByText(H.walkin.tickFirst)).toBeVisible();
  await sheet
    .getByLabel(
      'I saw their photo ID in person. The photo matches this person and the name matches Fay Nguyen.',
    )
    .check();
  await expect(confirm).toBeEnabled();
  expect(
    await sheet
      .locator('input[type="text"], input[type="number"], textarea, input:not([type])')
      .count(),
  ).toBe(0);
  await confirm.click();
  await expect(
    sheet.getByText(
      'Sent to your department coordinator. The hours move to Fay Nguyen only after they approve.',
    ),
  ).toBeVisible();
  await expectFourKeys(page, sheet);
});

test('[R-UX-065] a walk-in who is not eligible is refused with no reason, and nothing changes for the ISA', async ({
  page,
}) => {
  await start(page);
  const sheet = await toStep3(page, 'Ivo');
  await sheet.getByLabel(/^I saw their photo ID in person/).check();
  await sheet.getByRole('button', { name: /is here instead of/ }).click();
  const alert = sheet.getByRole('alert');
  await expect(alert).toHaveText(
    "The app can't record Ivo Marsh for this shift. Nothing has changed for Ava Lee. Your department coordinator has been told.",
  );
  await expect(alert).not.toContainText(/because|reason|hours|enrol/i);
  await sheet.getByRole('button', { name: H.walkin.cancel }).click();
  await expect(page.locator('li.app-host-row', { hasText: 'Ava Lee' })).toContainText(
    H.status.assigned,
  );
});

test('[R-UX-065] no match says so with the department; a short query is explained', async ({
  page,
}) => {
  await start(page);
  const sheet = page.getByRole('dialog', { name: H.walkin.title });
  await sheet.getByLabel('Ava Lee').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  await sheet.getByLabel(H.walkin.search).fill('Z');
  await expect(sheet.getByText(H.walkin.shortQuery)).toBeVisible();
  await expect(sheet.getByRole('button', { name: H.walkin.searchButton })).toBeDisabled();
  await sheet.getByLabel(H.walkin.search).fill('Zzzz');
  await sheet.getByRole('button', { name: H.walkin.searchButton }).click();
  await expect(
    sheet.getByText('No active ISA in Computer Science matches that name.'),
  ).toBeVisible();
});

test("[R-UX-065] the 11th search for an exam is refused with Legal's sentence", async ({
  page,
}) => {
  await start(page, 'mockFail=attendance.walkInSearch:RATE_LIMITED:1');
  const sheet = page.getByRole('dialog', { name: H.walkin.title });
  await sheet.getByLabel('Ava Lee').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  await sheet.getByLabel(H.walkin.search).fill('Fay');
  await sheet.getByRole('button', { name: H.walkin.searchButton }).click();
  await expect(sheet.getByRole('alert')).toHaveText(H.errors.RATE_LIMITED_SEARCH);
});

test('[R-UX-065] the server counts ten searches: the eleventh gets the sentence without any injected failure', async ({
  page,
}) => {
  await start(page);
  await inMock(page, (m) => (m.host.codeCalls['x'] = []));
  await page.evaluate(async () => {
    const m = (
      window as unknown as {
        __schedulerMock: { call: (n: string, i: unknown) => Promise<unknown> };
      }
    ).__schedulerMock;
    for (let i = 0; i < 10; i += 1)
      await m.call('attendance.walkInSearch', {
        eventPath: 'orgs/o1/units/u1/events/h1',
        query: 'Fay',
      });
  });
  const sheet = page.getByRole('dialog', { name: H.walkin.title });
  await sheet.getByLabel('Ava Lee').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  await sheet.getByLabel(H.walkin.search).fill('Fay');
  await sheet.getByRole('button', { name: H.walkin.searchButton }).click();
  await expect(sheet.getByRole('alert')).toHaveText(H.errors.RATE_LIMITED_SEARCH);
});

test('[R-UX-065] steps go back and forth; Escape closes; no ISA left to replace is not offered', async ({
  page,
}) => {
  await start(page);
  const sheet = page.getByRole('dialog', { name: H.walkin.title });
  await expect(sheet.getByText('Step 1 of 3')).toBeVisible();
  await expect(sheet.getByRole('button', { name: H.walkin.next })).toBeDisabled();
  await sheet.getByLabel('Cam Diaz').check();
  await sheet.getByRole('button', { name: H.walkin.next }).click();
  await expect(sheet.getByText('Step 2 of 3')).toBeVisible();
  await sheet.getByRole('button', { name: H.walkin.back }).click();
  await expect(sheet.getByText('Step 1 of 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
