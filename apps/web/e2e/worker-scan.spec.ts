import { expect, test, type Page } from '@playwright/test';
import { openApp, S } from './helpers';

interface Camera {
  readonly qr?: string;
  readonly deny?: boolean;
  /** How long the permission prompt takes to be answered. */
  readonly delayMs?: number;
}

/** A camera and a QR reader that are only pretend. `__stopped` counts the camera tracks stopped. */
async function fakeCamera(page: Page, options: Camera = {}) {
  await page.addInitScript((o) => {
    const w = window as unknown as Record<string, unknown>;
    w['__stopped'] = 0;
    w['BarcodeDetector'] = class {
      detect() {
        return Promise.resolve(o.qr === undefined ? [] : [{ rawValue: o.qr }]);
      }
    };
    navigator.mediaDevices.getUserMedia = () =>
      new Promise((ok, no) =>
        setTimeout(() => {
          if (o.deny === true) return no(new DOMException('no', 'NotAllowedError'));
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          canvas.getContext('2d')?.fillRect(0, 0, 32, 32);
          const stream = canvas.captureStream();
          for (const track of stream.getTracks()) {
            const stop = track.stop.bind(track);
            track.stop = () => {
              w['__stopped'] = (w['__stopped'] as number) + 1;
              stop();
            };
          }
          ok(stream);
        }, o.delayMs ?? 0),
      );
  }, options);
}

const PIN = (page: Page) => page.getByLabel(S.checkin.field);
const CHECKED_IN = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'You are checked in for' });
const stopped = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stopped: number }).__stopped);

test('[R-UX-045] P-47: Scan code reads the QR and checks the person in', async ({ page }) => {
  await fakeCamera(page, { qr: 'checkin:v1:m3:482913' });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(CHECKED_IN(page)).toBeVisible();
});

test('[R-UX-045] P-47: a QR for another exam is refused and the person lands in the PIN input', async ({
  page,
}) => {
  await fakeCamera(page, { qr: 'checkin:v1:other:482913' });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanWrongEvent)).toBeVisible();
  await expect(PIN(page)).toBeFocused();
  await expect(CHECKED_IN(page)).toHaveCount(0);
});

test('[R-UX-045] P-47: a QR that is not a check-in code is ignored, so the scanner keeps looking', async ({
  page,
}) => {
  await fakeCamera(page, { qr: 'code=482913' });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanning)).toBeVisible();
  await expect(CHECKED_IN(page)).toHaveCount(0);
});

test('[R-UX-045] P-47: Enter code instead opens the PIN input, and the PIN checks in', async ({
  page,
}) => {
  await fakeCamera(page);
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(PIN(page)).toHaveCount(0);
  await page.getByRole('button', { name: S.checkin.enterInstead }).click();
  await expect(PIN(page)).toBeFocused();
  await PIN(page).fill('482913');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(CHECKED_IN(page)).toBeVisible();
});

test('[R-UX-045] P-47: a denied camera switches to the PIN input with a short message', async ({
  page,
}) => {
  await fakeCamera(page, { deny: true });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanDenied)).toBeVisible();
  await expect(PIN(page)).toBeFocused();
});

test('[R-UX-045] P-47: no code in 15 seconds switches to the PIN input', async ({ page }) => {
  await page.clock.install();
  await fakeCamera(page);
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanning)).toBeVisible();
  await page.clock.fastForward(14_000);
  await expect(page.getByText(S.checkin.scanning)).toBeVisible();
  await page.clock.fastForward(2_000);
  await expect(page.getByText(S.checkin.scanTimeout)).toBeVisible();
  await expect(PIN(page)).toBeFocused();
  expect(await stopped(page)).toBeGreaterThan(0);
});

test('[R-UX-045] P-47: a permission prompt answered after 15 seconds leaves no camera running', async ({
  page,
}) => {
  await page.clock.install();
  await fakeCamera(page, { delayMs: 20_000 });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await page.clock.fastForward(16_000);
  await expect(page.getByText(S.checkin.scanTimeout)).toBeVisible();
  expect(await stopped(page)).toBe(0);
  await page.clock.fastForward(5_000);
  await expect.poll(() => stopped(page)).toBeGreaterThan(0);
  await expect(PIN(page)).toBeVisible();
});

test('[R-UX-045] P-47: a browser that cannot scan still reaches the PIN input at once', async ({
  page,
}) => {
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanUnsupported)).toBeVisible();
  await expect(PIN(page)).toBeFocused();
});

test('[R-UX-045] P-47: a wrong PIN shows its error on the field itself', async ({ page }) => {
  await openApp(page, '/checkin');
  await PIN(page).fill('123');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(PIN(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(PIN(page)).toHaveAccessibleDescription(/6/);
});
