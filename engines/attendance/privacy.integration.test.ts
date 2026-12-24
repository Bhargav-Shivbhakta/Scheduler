import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATTENDANCE_FILES } from './privacy-files.fakes';

const ROOT = join(__dirname, '..', '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'coverage', '.git', '.tsbuild'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
/** Test, fake and (only under `apps/web/e2e/`) browser-spec files are not source. */
const isSource = (p: string): boolean =>
  !/\.test\.tsx?$|\.fakes\.ts$/.test(p) &&
  !(relative(ROOT, p).startsWith('apps/web/e2e/') && /\.spec\.tsx?$/.test(p));
const sources = (dir: string) => walk(join(ROOT, dir)).filter(isSource);

/**
 * P-70 (CEO, 2026-12-17): the host's live check-in roster (T2-016 host view, P-66) shows a
 * missing check-in to the event's own host, worded "No check-in recorded". Only these files may
 * name that status; they still never name the check-in records, and the tests below keep them
 * to the host view.
 */
const HOST_VIEW_ALLOWED = [
  'apps/web/src/api/types-host.ts',
  'apps/web/src/api/mock/host-core.ts',
  'apps/web/src/screens/host/window-model.ts',
];
const banned = (file: string): RegExp =>
  HOST_VIEW_ALLOWED.some((a) => relative(ROOT, file) === a)
    ? /\/checkins|engine-attendance/
    : /no_check_in|\/checkins|engine-attendance/;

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
      expect(text, file).not.toMatch(banned(file));
    }
  });

  it('[R-CHK-019] the host-view exception stays in host-only files and uses the approved wording', () => {
    for (const a of HOST_VIEW_ALLOWED) expect(a).toMatch(/host/);
    const strings = readFileSync(join(ROOT, 'apps/web/src/strings.json'), 'utf8');
    expect(strings).toMatch(/"no_check_in": "No check-in recorded"/);
    const screens = sources('apps/web/src/screens').filter((f) => !f.includes('/host/'));
    expect(screens.length).toBeGreaterThan(10);
    for (const file of screens) expect(readFileSync(file, 'utf8'), file).not.toMatch(/no_check_in/);
  });

  it('[R-CHK-019] nothing outside the host screens imports them or reads the host status', () => {
    const inside = (file: string) => relative(ROOT, file).startsWith('apps/web/src/screens/host/');
    const route = 'apps/web/src/app/routes.tsx';
    const files = sources('apps/web/src').filter((f) => !inside(f));
    expect(files.length).toBeGreaterThan(50);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      if (relative(ROOT, file) !== route)
        expect(text, file).not.toMatch(/screens\/host\/|\.\/host\//);
      expect(text, file).not.toMatch(/host\.status/);
    }
  });

  it('[R-CHK-019] only Booking and the eligibility inputs name the no_show slot state', () => {
    for (const file of outside()) {
      if (NO_SHOW_ALLOWED.some((a) => relative(ROOT, file) === a)) continue;
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/no_show/);
    }
  });
});
