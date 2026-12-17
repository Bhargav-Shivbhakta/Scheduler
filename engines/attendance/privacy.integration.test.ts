import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'coverage', '.git'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(name)) out.push(p);
  }
  return out;
}
const sources = (dir: string) =>
  walk(join(ROOT, dir)).filter((p) => !/\.test\.ts$|\.fakes\.ts$/.test(p));

describe('privacy of attendance records (integration)', () => {
  it('[R-CHK-019] no other engine or function reads a missing check-in or the check-in records', () => {
    const others = [
      ...sources('engines').filter((p) => !p.includes('/engines/attendance/')),
      ...sources('apps/functions/src').filter((p) => !p.includes('/attendance-')),
    ];
    for (const file of others) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/no_check_in|\/checkins|engine-attendance/);
    }
  });
});
