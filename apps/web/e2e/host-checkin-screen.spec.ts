import { expect, test } from '@playwright/test';
import { goTo } from './helpers';
import { H, inMock, openHost } from './host-helpers';

type Rec = Record<string, unknown>;

test('[R-UX-075] the screen is kept awake while the code screen is open and released on close; unsupported says so', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __wake: string[] }).__wake = log;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: () => (
          log.push('request'),
          Promise.resolve({ release: () => (log.push('release'), Promise.resolve()) })
        ),
      },
    });
  });
  await openHost(page, '/host/checkin/h1');
  await expect(page.locator('.sc-code__digits')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __wake: string[] }).__wake)).toEqual([
    'request',
  ]);
  await goTo(page, '/host');
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __wake: string[] }).__wake))
    .toEqual(['request', 'release']);
});

test('[R-UX-075] without a wake lock the screen asks to keep it on', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }),
  );
  await openHost(page, '/host/checkin/h1');
  await expect(page.getByText(H.code.wakeLock)).toBeVisible();
});

test('[R-UX-075] when the ISA checks in the screen says so for 3 s, then moves to the next; after 2 minutes it closes to the card', async ({
  page,
}) => {
  await openHost(page, '/host/checkin/h1');
  await expect(page.getByRole('region', { name: 'Code for Ava Lee' })).toBeVisible();
  await inMock(page, (m) =>
    Object.assign(((m.host.events[0] as Rec)['assignees'] as Rec[])[0] as Rec, {
      status: 'checked_in',
      method: 'code',
      at: new Date().toISOString(),
    }),
  );
  await page.clock.runFor(16_000);
  await expect(page.getByText(/Checked in at .* ✓/)).toBeVisible();
  await page.clock.runFor(3_500);
  await expect(page.getByRole('region', { name: 'Code for Ben Ortiz' })).toBeVisible();
  await page.clock.runFor(125_000);
  await expect(page).toHaveURL(/#\/host$/);
});

test('[R-UX-075] everyone checked in: "Everyone has checked in."', async ({ page }) => {
  await openHost(page, '/host/checkin/h1');
  await inMock(page, (m) =>
    ((m.host.events[0] as Rec)['assignees'] as Rec[]).forEach((a) =>
      Object.assign(a, { status: 'checked_in', method: 'code', at: new Date().toISOString() }),
    ),
  );
  await page.clock.runFor(20_000);
  await expect(page.getByText(H.code.allIn)).toBeVisible();
});

test('[R-UX-062] a cancelled exam closes the code screen with its sentence', async ({ page }) => {
  await openHost(page, '/host/checkin/h1');
  await inMock(page, (m) => ((m.host.events[0] as Rec)['cancelled'] = true));
  await page.clock.runFor(16_000);
  await expect(page.getByText(H.code.cancelled)).toBeVisible();
  await expect(page.locator('.sc-code__digits')).toHaveCount(0);
});
