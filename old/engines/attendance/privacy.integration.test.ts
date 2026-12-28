import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATTENDANCE_FILES } from './privacy-files.fakes';

const ROOT = join(__dirname, '..', '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'coverage', '.git'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const sources = (dir: string) =>
  walk(join(ROOT, dir)).filter((p) => !/\.test\.tsx?$|\.fakes\.ts$/.test(p));

const NO_SHOW_ALLOWED = [
  'engines/booking/host-reads.ts',
  'engines/booking/lifecycle.ts',
  'engines/booking/types.ts',
  'engines/hours/types.ts',
  'engines/hours/exclusion.ts',
  'engines/booking/set-attendance.ts',
  'engines/rules/eligibility-input.ts',
  'engines/rules/types.ts',
];
const outside = () => [
  ...sources('engines').filter((p) => !p.includes('/engines/attendance/')),
  ...sources('packs'),
  ...sources('apps/web'),
  ...sources('apps/functions/src').filter(
    (p) => !ATTENDANCE_FILES.some((a) => p.endsWith(`/${a}`)),
  ),
];

describe('privacy of attendance records (integration)', () => {
  it('[R-CHK-019] nothing outside Attendance reads a missing check-in or the check-in records', () => {
    expect(outside().length).toBeGreaterThan(20);
    for (const file of outside()) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/no_check_in|\/checkins|engine-attendance/);
    }
  });

  it('[R-CHK-019] only Booking and the eligibility inputs name the no_show slot state', () => {
    for (const file of outside()) {
      if (NO_SHOW_ALLOWED.some((a) => file.endsWith(a))) continue;
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/no_show/);
    }
  });
});
