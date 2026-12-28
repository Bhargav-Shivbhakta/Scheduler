import { expect, it, vi } from 'vitest';
import { S } from '../copy';
import { openCamera } from './scan-camera';
import { eventIdOf, fallbackText, readScan, SCAN_TIMEOUT_MS } from './scan-text';

it('[R-UX-045] P-47: only checkin:v1:<eventId>:<code> for this exam is a code', () => {
  expect(readScan('checkin:v1:e1:482913', 'e1')).toEqual({ kind: 'code', code: '482913' });
});

it('[R-UX-045] P-47: a code for another exam is refused, never used', () => {
  expect(readScan('checkin:v1:e2:482913', 'e1')).toEqual({ kind: 'wrongEvent' });
});

it('[R-UX-045] P-47: anything else is ignored and never mined for six digits', () => {
  for (const raw of [
    '482913',
    'code=482913',
    'checkin:v2:e1:482913',
    'checkin:v1:e1:48291',
    'checkin:v1:e1:4829134',
    'checkin:v1:e1:482913:extra',
    'xcheckin:v1:e1:482913',
    'https://example.invalid/?c=482913',
  ]) {
    expect(readScan(raw, 'e1'), raw).toEqual({ kind: 'ignore' });
  }
});

it('[R-UX-045] P-47: the event id is the last part of the event path', () => {
  expect(eventIdOf('orgs/o1/units/u1/events/e1')).toBe('e1');
});

it('[R-UX-045] P-47: the scanner gives up after 15 seconds and each way out has its own sentence', () => {
  expect(SCAN_TIMEOUT_MS).toBe(15_000);
  expect(fallbackText('manual')).toBeUndefined();
  expect(fallbackText('denied')).toBe(S.checkin.scanDenied);
  expect(fallbackText('timeout')).toBe(S.checkin.scanTimeout);
  expect(fallbackText('error')).toBe(S.checkin.scanFailed);
  expect(fallbackText('unsupported')).toBe(S.checkin.scanUnsupported);
  expect(fallbackText('wrongEvent')).toBe(S.checkin.scanWrongEvent);
});

function fakeMedia(delayMs: number) {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }, { stop }] } as unknown as MediaStream;
  const getUserMedia = () =>
    new Promise<MediaStream>((ok) => setTimeout(() => ok(stream), delayMs));
  return { media: { getUserMedia }, stop, stream };
}

it('[R-UX-045] P-47: a camera that starts after the scanner was left is stopped at once', async () => {
  vi.useFakeTimers();
  const { media, stop } = fakeMedia(16_000);
  let left = false;
  setTimeout(() => (left = true), SCAN_TIMEOUT_MS);
  const opened = openCamera(media, () => left);
  await vi.advanceTimersByTimeAsync(16_000);
  expect(await opened).toBeUndefined();
  expect(stop).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});

it('[R-UX-045] P-47: a camera that starts while the scanner is showing is kept', async () => {
  vi.useFakeTimers();
  const { media, stop, stream } = fakeMedia(2_000);
  const opened = openCamera(media, () => false);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await opened).toBe(stream);
  expect(stop).not.toHaveBeenCalled();
  vi.useRealTimers();
});
