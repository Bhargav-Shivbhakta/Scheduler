import { expect, test, type Page } from '@playwright/test';
import { failNext, S } from './helpers';
import { H, inMock, openHost, row } from './host-helpers';

type Rec = Record<string, unknown>;

async function dismiss(page: Page) {
  await page.getByRole('button', { name: H.checkin.popupClose }).click();
}

async function markAva(page: Page) {
  await page.getByRole('button', { name: /^Mark present: Ava Lee/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Mark Ava Lee present?' });
  await expect(sheet.getByRole('heading')).toBeFocused();
  await expect(
    sheet.getByText(
      'This records that Ava Lee was here for Midterm 1, CS 150. Only mark people you saw here.',
    ),
  ).toBeVisible();
  const confirm = sheet.getByRole('button', { name: H.mark.confirm });
  await expect(confirm).toBeDisabled();
  await sheet.getByLabel(H.mark.reasons.device_problem).check();
  await confirm.click();
}

test('[R-UX-063] Mark present: reason first, then a 10-second Undo bar with focus on Undo', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  await markAva(page);
  const undo = page.getByRole('button', { name: 'Undo marking Ava Lee present' });
  await expect(undo).toBeFocused();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Ava Lee marked present. Undo available for 10 seconds' }),
  ).toBeVisible();
  await expect(row(page, 'Ava Lee')).toContainText(H.status.checked_in);
  await expect(page.getByRole('button', { name: /^Mark present: Ava Lee/ })).toHaveCount(0);
});

test('[R-UX-063] Undo restores the row and the focus goes back to it', async ({ page }) => {
  await openHost(page);
  await dismiss(page);
  await markAva(page);
  await page.getByRole('button', { name: 'Undo marking Ava Lee present' }).click();
  await expect(page.getByText(S.host.mark.undone.replace('{name}', 'Ava Lee'))).toBeVisible();
  await expect(row(page, 'Ava Lee')).toContainText(H.status.assigned);
  await expect(row(page, 'Ava Lee')).toBeFocused();
});

test('[R-UX-063] the bar ends by itself after 10 seconds and focus returns to the row; the mark stays', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  await markAva(page);
  await page.clock.runFor(10_500);
  await expect(page.getByRole('button', { name: 'Undo marking Ava Lee present' })).toHaveCount(0);
  await expect(row(page, 'Ava Lee')).toBeFocused();
  await expect(row(page, 'Ava Lee')).toContainText(H.status.checked_in);
});

test('[R-UX-063] an undo the server refuses as too late says so', async ({ page }) => {
  await openHost(page, '/host', 'mockFail=attendance.unconfirm:UNDO_EXPIRED:1');
  await dismiss(page);
  await markAva(page);
  await page.getByRole('button', { name: 'Undo marking Ava Lee present' }).click();
  await expect(page.getByRole('alert')).toHaveText(H.mark.undoExpired);
});

test('[R-UX-063] the ISA got there first: the sheet says "{name} just checked in" and records nothing', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  await page.getByRole('button', { name: /^Mark present: Ava Lee/ }).click();
  await inMock(page, (m) =>
    Object.assign(((m.host.events[0] as Rec)['assignees'] as Rec[])[0] as Rec, {
      status: 'checked_in',
      method: 'code',
      at: new Date().toISOString(),
    }),
  );
  const sheet = page.getByRole('dialog', { name: 'Mark Ava Lee present?' });
  await sheet.getByLabel(H.mark.reasons.other).check();
  await sheet.getByRole('button', { name: H.mark.confirm }).click();
  await expect(sheet.getByText('Ava Lee just checked in')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo marking Ava Lee present' })).toHaveCount(0);
});

test('[R-UX-063] a double tap marks once; the sheet shows the sentence for a refusal', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockFail=attendance.confirm:WINDOW_CLOSED:1');
  await dismiss(page);
  await page.getByRole('button', { name: /^Mark present: Ben Ortiz/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel(H.mark.reasons.no_device).check();
  await sheet.getByRole('button', { name: H.mark.confirm }).dblclick();
  await expect(sheet.getByRole('alert')).toHaveText(H.errors.WINDOW_CLOSED);
  await sheet.getByRole('button', { name: H.mark.cancel }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Mark present: Ben Ortiz/ })).toBeFocused();
});

test('[R-UX-063] Escape closes the sheet and focus returns to the button that opened it', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  const open = page.getByRole('button', { name: /^Mark present: Cam Diaz/ });
  await open.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('[R-UX-066] marking anyone present counts as check-in run: at the close the others read "No check-in recorded" and no not-run card shows', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  await markAva(page);
  await page.clock.runFor(21 * 60_000);
  await expect(page.getByText(/Check-in not run\. Confirm who was here by/)).toHaveCount(0);
  await expect(row(page, 'Ben Ortiz')).toContainText(H.status.no_check_in);
  await expect(
    page.getByText(/Check-in closed\. You can still mark people present until .* P[SD]T\./),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Mark present: Ben Ortiz/ }).click();
  await page.getByRole('dialog').getByLabel(H.mark.reasons.other).check();
  await page.getByRole('dialog').getByRole('button', { name: H.mark.confirm }).click();
  await expect(row(page, 'Ben Ortiz')).toContainText(H.status.checked_in);
  await expect(row(page, 'Ben Ortiz')).not.toContainText('after the exam started');
});

test('[R-UX-066] nobody ran check-in: the "not run" card, then "Was here" and "Wasn\'t here" per ISA', async ({
  page,
}) => {
  await openHost(page, '/host', 'mockScenario=hostNotRun');
  await dismiss(page).catch(() => undefined);
  const card = page.getByRole('region', { name: 'Midterm 2, CS 210' });
  await expect(
    card.getByText(/Check-in not run\. Confirm who was here by .* P[SD]T\./),
  ).toBeVisible();
  await card.getByRole('button', { name: H.notRun.open }).click();
  const sheet = page.getByRole('dialog', { name: H.notRun.title });
  await expect(sheet.getByText(H.notRun.note)).toBeVisible();
  await expect(sheet.getByRole('button', { name: H.notRun.save })).toBeDisabled();
  await sheet.getByRole('group', { name: 'Dev Rao' }).getByLabel(H.notRun.was).check();
  await sheet.getByRole('group', { name: 'Eli Kim' }).getByLabel(H.notRun.wasnt).check();
  await sheet.getByRole('button', { name: H.notRun.save }).click();
  await expect(sheet.getByText(H.notRun.saved)).toBeVisible();
  await sheet.getByRole('button', { name: H.walkin.done }).click();
  await expect(row(page, 'Dev Rao')).toContainText(H.status.checked_in);
  await expect(row(page, 'Eli Kim')).toContainText(H.status.not_run);
});

test('[R-UX-066] the not-run answers need a connection; a refusal shows its sentence', async ({
  page,
}) => {
  await openHost(
    page,
    '/host',
    'mockScenario=hostNotRun&mockFail=attendance.confirmNotRun:WINDOW_CLOSED:1',
  );
  await dismiss(page).catch(() => undefined);
  await page.getByRole('button', { name: H.notRun.open }).click();
  const sheet = page.getByRole('dialog', { name: H.notRun.title });
  await sheet.getByRole('group', { name: 'Dev Rao' }).getByLabel(H.notRun.was).check();
  await sheet.getByRole('button', { name: H.notRun.save }).click();
  await expect(sheet.getByRole('alert')).toHaveText(H.errors.WINDOW_CLOSED);
  await failNext(page, 'attendance.hostView', 'NETWORK');
});

test('[R-UX-068] "after the exam started" shows on the code check-in row only, in plain style', async ({
  page,
}) => {
  await openHost(page);
  await dismiss(page);
  await inMock(page, (m) =>
    Object.assign(((m.host.events[0] as Rec)['assignees'] as Rec[])[1] as Rec, {
      status: 'checked_in',
      method: 'code',
      afterStart: true,
      at: new Date().toISOString(),
    }),
  );
  await page.clock.runFor(16_000);
  const ben = row(page, 'Ben Ortiz');
  await expect(ben).toContainText(
    /Checked in at \d{1,2}:\d{2} (AM|PM) P[SD]T, after the exam started/,
  );
  await expect(ben.locator('svg')).toHaveCount(1);
  await expect(row(page, 'Ava Lee')).not.toContainText('after the exam started');
  await expect(page.getByText(/\blate\b|tardy/i)).toHaveCount(0);
});
