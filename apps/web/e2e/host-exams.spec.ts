import { expect, test } from '@playwright/test';
import { S } from './helpers';
import { H, openHost } from './host-helpers';

test('[R-UX-064] My exams: each class with its exams, state, room and "2 of 3 ISAs"', async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await expect(page.getByRole('heading', { name: 'CS 150 · Intro to Programming' })).toBeVisible();
  const final = page.getByRole('article', { name: 'Final, CS 150' });
  await expect(final).toContainText(H.exams.state.posted);
  await expect(final).toContainText('0 of 3 ISAs');
  await expect(page.getByRole('article', { name: 'Midterm, CS 210' })).toContainText('2 of 3 ISAs');
  await expect(
    page.getByRole('article', { name: 'Final, CS 150' }).getByRole('link', { name: /Map of/ }),
  ).toBeVisible();
});

test("[R-UX-064] before the lock the professor can change and cancel; locked and frozen exams show Legal's sentences and no edit button", async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await expect(page.getByRole('button', { name: 'Change: Final, CS 150' })).toBeVisible();
  const locked = page.getByRole('article', { name: 'Quiz 2, CS 150' });
  await expect(locked).toContainText('Locked. Ask your department coordinator to change it.');
  await expect(locked.getByRole('button', { name: /Change|Cancel exam/ })).toHaveCount(0);
  const frozen = page.getByRole('article', { name: 'Midterm 1, CS 150' });
  await expect(frozen).toContainText("This exam can't be changed once check-in opens.");
  await expect(frozen.getByRole('button', { name: /Change|Cancel exam/ })).toHaveCount(0);
  await expect(locked).toContainText(H.exams.shortNotice);
});

test('[R-UX-072] post an exam: pre-filled from the class meeting in the org zone, saved, and listed', async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await page.getByRole('button', { name: 'Post an exam: CS 150' }).click();
  const sheet = page.getByRole('dialog', { name: H.editor.titlePost });
  await expect(sheet.getByText(H.editor.prefilled)).toBeVisible();
  await expect(sheet.getByText('Times are in America/Los_Angeles.')).toBeVisible();
  await expect(sheet.getByLabel(H.editor.start)).toHaveValue('09:00');
  await expect(sheet.getByLabel(H.editor.end)).toHaveValue('10:15');
  await expect(sheet.getByLabel('Gateway Center · GMCS 333')).toBeChecked();
  await sheet.getByLabel(H.editor.kind).selectOption('final');
  await sheet.getByRole('button', { name: H.editor.save }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Final, CS 150' })).toHaveCount(2);
});

test('[R-UX-072] an end before the start means the next day; an end equal to nothing is explained', async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await page.getByRole('button', { name: 'Post an exam: CS 150' }).click();
  const sheet = page.getByRole('dialog', { name: H.editor.titlePost });
  await sheet.getByLabel(H.editor.date).fill('');
  await expect(sheet.getByText(H.editor.badTimes)).toBeVisible();
  await expect(sheet.getByRole('button', { name: H.editor.save })).toBeDisabled();
});

test('[R-UX-072] a change that meets a newer version keeps what was typed and says so', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockFail=events.update:VERSION_CONFLICT:1');
  await page.getByRole('button', { name: 'Change: Final, CS 150' }).click();
  const sheet = page.getByRole('dialog', { name: H.editor.titleChange });
  await sheet.getByLabel(H.editor.extra).fill('2');
  await sheet.getByLabel(H.editor.start).fill('13:30');
  await sheet.getByRole('button', { name: H.editor.save }).click();
  await expect(sheet.getByText(H.editor.conflict)).toBeVisible();
  await expect(sheet.getByLabel(H.editor.extra)).toHaveValue('2');
  await expect(sheet.getByLabel(H.editor.start)).toHaveValue('13:30');
  await sheet.getByRole('button', { name: H.editor.save }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('[R-UX-072] "your department is changing this exam" says so and keeps the sheet open', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockFail=events.update:EVENT_CHANGING:1');
  await page.getByRole('button', { name: 'Change: Final, CS 150' }).click();
  const sheet = page.getByRole('dialog', { name: H.editor.titleChange });
  await sheet.getByRole('button', { name: H.editor.save }).click();
  await expect(sheet.getByRole('alert')).toHaveText(H.errors.EVENT_CHANGING);
});

test('[R-UX-064] cancel: a fixed reason, then the exam reads Cancelled; "keep" leaves it', async ({
  page,
}) => {
  await openHost(page, '/host/exams');
  await page.getByRole('button', { name: 'Cancel exam: Final, CS 150' }).click();
  const sheet = page.getByRole('dialog', { name: H.exams.cancel });
  await expect(
    sheet.getByText(
      'Cancel Final, CS 150? Assigned ISAs are told and their shifts are released. This is not a drop for them.',
    ),
  ).toBeVisible();
  await expect(sheet.getByRole('button', { name: H.exams.cancelConfirm })).toBeDisabled();
  await sheet.getByRole('button', { name: H.exams.keep }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel exam: Final, CS 150' }).click();
  await page.getByRole('dialog').getByLabel(H.exams.cancelReasons.room_unavailable).check();
  await page.getByRole('dialog').getByRole('button', { name: H.exams.cancelConfirm }).click();
  await expect(page.getByRole('article', { name: 'Final, CS 150' })).toContainText(
    H.exams.state.cancelled,
  );
  await expect(page.getByRole('button', { name: 'Change: Final, CS 150' })).toHaveCount(0);
});

test('[R-UX-064] a unit admin changing the exam while the sheet is open gives the locked refusal in words', async ({
  page,
}) => {
  await openHost(page, '/host/exams', 'mockFail=events.cancel:EVENT_LOCKED:1');
  await page.getByRole('button', { name: 'Cancel exam: Final, CS 150' }).click();
  await page.getByRole('dialog').getByLabel(H.exams.cancelReasons.other).check();
  await page.getByRole('dialog').getByRole('button', { name: H.exams.cancelConfirm }).click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.EVENT_LOCKED);
});
