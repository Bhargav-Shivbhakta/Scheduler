import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { S } from './copy';

import { ERROR_CODES } from './api/types';

const ADMIN_ERROR_KEYS = ERROR_CODES.slice(ERROR_CODES.indexOf('ALREADY_DECIDED'));
const root = new URL('../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const pack = read('packs/proctoring/reporting-copy.ts');
const text = read('engines/booking/overcap/text.ts');
const additions = read('engines/import/commit-additions.ts');

/** The value of `export const NAME = '...'` or "..." (one string, possibly on the next line). */
function constant(source: string, name: string): string {
  const m = new RegExp(
    `export const ${name}\\s*=\\s*(['"])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`,
    's',
  ).exec(source);
  if (m?.[2] === undefined) throw new Error(`${name} not found`);
  return m[2].replace(/\\(['"\\])/g, '$1');
}

it('[R-UX-094] the long fixed texts equal the pack and engine texts character for character', () => {
  expect(S.admin.coordinatorConfirmation).toBe(constant(text, 'COORDINATOR_CONFIRMATION_TEXT'));
  expect(S.admin.otherJob).toBe(constant(text, 'OTHER_JOB_NOTE'));
  expect(S.admin.tooLowCoordinator).toBe(constant(text, 'TOO_LOW_COORDINATOR_TEXT'));
  expect(S.admin.csv.handling).toBe(constant(pack, 'CSV_HANDLING_NOTICE'));
  expect(S.admin.import.rosterAttest).toBe(constant(additions, 'ATTESTATION_TEXT'));
});

it('[R-UX-094] the summary notice equals the pack notice for the product description', () => {
  const template = /export const notice = \(product: string\): string =>\s*`([^`]*)`/s.exec(
    pack,
  )?.[1];
  expect(S.admin.summary.notice).toBe(
    template?.replace('${product}', 'the proctoring scheduling app'),
  );
});

it('[R-UX-094] status, method, role, accuracy, subtotal and not-final labels are in the pack word for word', () => {
  const labels = [
    ...Object.values(S.admin.summary.statusLabels),
    S.admin.summary.methodLabels.code,
    S.admin.summary.methodLabels.host,
    S.admin.summary.methodLabels.admin_correction,
    S.admin.summary.methodLabels.walkin,
    S.admin.summary.roleLabels.host,
    S.admin.summary.roleLabels.admin,
    S.admin.summary.canChange,
    S.admin.summary.updated,
    S.admin.summary.generated,
    S.admin.summary.inUnitOnly,
    S.admin.summary.notFinal,
    ...Object.values(S.admin.summary.totals),
  ];
  expect(labels).toHaveLength(22);
  for (const label of labels) expect(pack, label).toContain(`'${label}'`);
});

it('[R-UX-094] the Legal-ruled new texts are exactly as approved (L3 4.2)', () => {
  expect(S.admin.due.overdue).toBe('Past due since {date}. Nothing changes until you decide.');
  expect(S.admin.overcap.decided).toBe('That request has already been decided.');
  expect(S.admin.overcap.trialOff).toBe('Over-20 requests are off in this trial.');
  expect(S.admin.csv.expired).toBe('This download link expired. Create a new one.');
  expect(S.admin.csv.ack).toBe("I've read this and will handle the file as described.");
  expect(S.admin.csv.trialOff).toBe(
    'Downloads are off in this trial, so that all trial data can be deleted when it ends.',
  );
  expect(S.admin.summary.afterStart).toBe('Checked in at {time}, after the exam started');
  expect(S.admin.attention.intro).toBe(
    'These need a person to decide. Nothing here changes on its own.',
  );
  expect(Object.values(S.admin.attention.kinds)).toEqual([
    'Check-in record to review',
    'Over-20 request',
    'Check-in not run',
    "Records that don't match",
    'Correction request',
    'Walk-in to approve',
    'Attendance to confirm (walk-in not approved)',
    'Over the weekly limit after a correction',
    'Exams in the next 14 days with no professor linked',
  ]);
  expect(S.admin.walkin.body).toBe(
    'The professor recorded {walkIn} as here instead of {absent} for {exam}. The professor confirmed they checked a photo ID in person.',
  );
  expect(S.admin.walkin.legend).toBe('For {absent}:');
  expect(S.admin.walkin.recordAs).toBe('Record as "No check-in recorded"');
  expect(S.admin.walkin.leave).toBe('Leave as is');
  expect(S.admin.walkin.help).toBe(
    '{absent} is told if a missing check-in is recorded, and can ask for a correction.',
  );
  expect(Object.values(S.admin.walkin.declineReasons)).toEqual([
    "Couldn't confirm who it was",
    'Not eligible for this shift',
    'Other reason',
  ]);
});

it('[R-UX-094] the over-20 decline reasons are exactly as approved', () => {
  expect(Object.values(S.admin.overcap.declineReasons)).toEqual([
    "Grading hours can't be lowered this week",
    'Department staffing needs',
    'Other reason',
  ]);
});

it('[R-UX-094] the temporary proctor texts are exactly as approved', () => {
  expect(S.admin.temp.intro).toBe(
    "Add someone HR has already hired as an ISA. {product} doesn't hire.",
  );
  expect(S.admin.temp.confirm).toBe(
    'Give {email} proctoring access in {unit} from {start} to {end}? Access ends at 11:59 PM {zone} on {end}.',
  );
  expect(S.admin.temp.endsSoon).toBe('Ends in {n} days');
});

it('[R-UX-094] the import, tester, unit and trial texts are exactly as approved', () => {
  expect(S.admin.import.typeCount).toBe('This adds {n} people. Type {n} to confirm.');
  expect(S.admin.import.removeCount).toBe('This removes {n} people. Type {n} to confirm.');
  expect(S.admin.import.removeBody).toBe(
    'Removed people lose access, their future shifts are released and re-offered, and they get a notice with no reason. This is not a drop.',
  );
  expect(S.admin.import.progress).toBe(
    'Saving {done} of {total} rows. You can close this page; saving continues.',
  );
  expect(S.admin.import.busy).toBe('Another import of this kind is in progress (started {time}).');
  expect(S.admin.import.demo).toBe(
    'Demo University: upload only generated demo files. Never upload real university files.',
  );
  expect(S.admin.import.trialOff).toBe(
    'Uploads are off in this trial. The trial uses no files from SDSU systems.',
  );
  expect(S.admin.testers.header).toBe(
    'Trial ends {date} ({zone}). All trial data is deleted within 7 days after that.',
  );
  expect(S.admin.testers.removeConfirm).toBe(
    'Remove {name}? They lose access now. Their shifts are released, and their name, email and account are deleted within 7 days.',
  );
  expect(S.admin.units.intro).toBe(
    "Totals by department only. Department coordinators see each ISA's rows.",
  );
  expect(S.trial.banner).toBe(
    'Trial — not official. Departments still assign proctors the usual way. Hours here are not used for pay.',
  );
  expect(S.trial.editorNote).toBe(
    'This is a trial. Keep arranging proctors for this exam the usual way. No exam depends on this app.',
  );
  expect(S.legal.a11y).toBe(
    'Accessibility: we are working to meet WCAG 2.1 AA. If something is hard to use, tell us at {privacyContact} and we will help you another way.',
  );
});

it('[R-UX-095] no admin sentence says no-show, absent, missed or failed', () => {
  const words = /no-show|no show|\babsent\b|\bmissed\b|\bfailed\b/i;
  const text = JSON.stringify(S.admin).replace(/\{\w+\}/g, '');
  expect(text).not.toMatch(words);
  const mine = ADMIN_ERROR_KEYS.map((k) => (S.errors as unknown as Record<string, string>)[k]);
  expect(mine.join(' ')).not.toMatch(words);
});
