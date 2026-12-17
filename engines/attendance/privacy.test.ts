import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hostConfirm } from './host-confirm';
import { qrPayloadOf } from './code';
import { EVENT_PATH, checkinOf, ctxOf, makeWorld } from './testing.fakes';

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
/**
 * The only files in the functions app that may read attendance records, by exact name. A new
 * file is NOT exempt because its name starts with `attendance-`: add it here with a reason (T-60).
 */
const ATTENDANCE_FILES = [
  'attendance-functions.ts',
  'attendance-handlers.ts',
  'attendance-keys.ts',
  'attendance-source.ts',
  // Reporting's adapter: Attendance's own audited and own-record reads only (no direct documents)
  'attendance-summary-facts.ts',
  'attendance-summary-source.ts',
];
const sources = (dir: string) =>
  walk(join(ROOT, dir)).filter((p) => !/\.test\.ts$|\.fakes\.ts$/.test(p));

describe('privacy of attendance records', () => {
  it('[R-CHK-019] no other engine or function reads a missing check-in or the check-in records', () => {
    const others = [
      ...sources('engines').filter((p) => !p.includes('/engines/attendance/')),
      ...sources('apps/functions/src').filter(
        (p) => !ATTENDANCE_FILES.some((a) => p.endsWith(`/${a}`)),
      ),
    ];
    for (const file of others) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/no_check_in|\/checkins|engine-attendance/);
    }
  });

  it('[R-CHK-019] worker-facing text says "No check-in recorded", never absent or no-show', () => {
    for (const file of sources('engines/attendance')) {
      const strings =
        readFileSync(file, 'utf8')
          .split('\n')
          .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
          .join('\n')
          .match(/(['"`])(?:(?!\1).)*\1/g) ?? [];
      const bad = strings.filter((s) => /absent|no-show|no show/i.test(s));
      expect(bad, file).toEqual([]);
    }
  });
});

describe('privacy of attendance records (2)', () => {
  it('[R-CHK-022] a check-in record holds only the known fields: no place, address, device or image', async () => {
    const w = makeWorld();
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
    expect(Object.keys(w.store.at(checkinOf('w1')) ?? {}).sort()).toEqual(
      [
        'at',
        'confirmedBy',
        'contest',
        'correction',
        'eventId',
        'firstCodeShownAt',
        'hostConfirmedAt',
        'hostIds',
        'method',
        'personId',
        'reasonCode',
        'status',
        'unitId',
        'updatedAt',
        'updatedBy',
      ].sort(),
    );
  });

  it('[R-CHK-022] the QR payload holds the event ID and the code and no person ID', () => {
    const qr = qrPayloadOf('e1', '123456');
    expect(qr.split(':')).toEqual(['checkin', 'v1', 'e1', '123456']);
  });
});
