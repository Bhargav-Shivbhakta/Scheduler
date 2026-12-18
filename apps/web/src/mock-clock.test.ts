import { afterEach, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { mockClock } from './bootstrap-mock';

afterEach(() => vi.unstubAllEnvs());

it('[R-SEC-069] with VITE_MOCK_NOW the mock app starts at that instant whatever the real time of day is', () => {
  const at = Date.UTC(2027, 2, 2, 17, 0, 0);
  vi.stubEnv('VITE_MOCK_NOW', String(at));
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2030-07-01T23:59:00Z'));
  const clock = mockClock();
  expect(clock()).toBe(at);
  vi.advanceTimersByTime(90_000);
  expect(clock()).toBe(at + 90_000);
  vi.useRealTimers();
});

it('[R-SEC-069] without VITE_MOCK_NOW the clock is the real one', () => {
  vi.stubEnv('VITE_MOCK_NOW', '');
  expect(Math.abs(mockClock()() - Date.now())).toBeLessThan(1000);
});

it('[R-SEC-069] no e2e spec reads the real clock; they use MOCK_NOW', () => {
  const dir = new URL('../e2e/', import.meta.url).pathname;
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
    const text = readFileSync(`${dir}${name}`, 'utf8');
    expect(text, name).not.toMatch(/Date\.now\(\)|new Date\(\)/);
  }
});
