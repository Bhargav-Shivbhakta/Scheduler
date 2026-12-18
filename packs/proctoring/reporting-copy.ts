import { shiftNote } from '@scheduler/engine-reporting';
import type { ReportCopy, ShiftNoteInput } from '@scheduler/engine-reporting';

/**
 * How the notices name the product (Legal L13-4): a description, used only mid-sentence, until the
 * CEO names the product and a trademark search clears the name.
 */
export const PRODUCT_NAME = 'the proctoring scheduling app';

/**
 * Legal R13-2 (b), word for word: on the summary screen, in row 1 of the CSV and in every report
 * that shows minutes. The summary is never a time record.
 */
export const notice = (product: string): string =>
  `Scheduled proctoring credit and check-in records from ${product}. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference.`;

/** Legal R13-7, L13-3 and the T2-016 labels (R-CHK-044): no-show is never shown; a row not yet closed out says it is not final. */
export function reportCopy(product: string = PRODUCT_NAME): ReportCopy {
  return {
    notice: notice(product),
    filePrefix: 'proctoring-summary',
    statusLabels: {
      present: 'Checked in',
      missing: 'No check-in recorded',
      pending: 'No check-in recorded yet (not final)',
      contested: 'Under review (ISA asked for a correction)',
      corrected: 'Corrected by {role}',
      // Legal 6.1 (T2-014/015/016 pre-review): shown word for word.
      not_run: 'Check-in not run',
      substitute_pending: 'Walk-in waiting for approval',
      substituted: 'Covered by another ISA',
      // Legal L16-8: never "worked"; the app is not the timesheet.
      walk_in_not_approved: 'Walk-in not approved',
    },
    canChange: 'Can still change until {date}',
    updated: 'Updated {date}',
    inUnitOnly: 'in {unit} only',
    generated: 'Generated {date}',
    // Legal L13-9
    methodLabels: {
      code: 'Check-in code',
      host: 'Confirmed by professor',
      admin_correction: 'Corrected by department admin',
      // Legal L2 (T2-016 build review): nothing was corrected, the coordinator confirmed.
      admin_confirm: 'Confirmed by department coordinator',
      walk_in: 'Walk-in, approved by department coordinator',
    },
    roleLabels: { host: 'Professor', admin: 'Department admin' },
    // Legal L13-5: scheduled credit, never "worked"; "all of" once the part ends the month
    totalLabels: {
      part: 'Scheduled minutes, this part',
      partCheckedIn: 'Scheduled minutes of shifts with a check-in, this part',
      monthSoFar: 'Scheduled minutes, {month} so far',
      monthSoFarCheckedIn: 'Scheduled minutes of shifts with a check-in, {month} so far',
      monthAll: 'Scheduled minutes, all of {month}',
      monthAllCheckedIn: 'Scheduled minutes of shifts with a check-in, all of {month}',
    },
    // Legal 6.1 (T2-014/015/016 pre-review), same words as `worker.afterStart` (R-CHK-045)
    afterStart: 'Checked in at {time}, after the exam started',
    hrNote: `${product.charAt(0).toUpperCase()}${product.slice(1)} isn't your timesheet: record the time you actually worked on your HR timesheet, and talk to your coordinator if you have questions.`,
    // Legal L13-6
    notFinal: 'Not final. This summary is ready on {date}.',
  };
}

/** Legal R13-5 (c): the coordinator confirms this before a CSV is made. */
export const CSV_HANDLING_NOTICE =
  'This file contains FERPA-protected records of student employees. Keep it only in university-approved storage, share it only with staff who need it for payroll, and delete it when you are done.';

/** Legal R13-1: shown beside every Copy button for a punch note. */
export const PUNCH_NOTE_COPY_LINE =
  'This note describes the shift for your timesheet comment. Punch the times you actually worked, even if they differ from the schedule. Your HR timesheet is the official record.';

/**
 * The line an ISA pastes into the comment of their HR timesheet (R13-1): the scheduled times only,
 * in the organization's zone. It never fills a time field and shows no minutes.
 */
// @rule R-RPT-008
// @rule R-RPT-009
export function punchNote(
  slot: ShiftNoteInput,
  timeZone: string,
): { note: string; copyLine: string } {
  return { note: shiftNote('Proctoring:', slot, timeZone), copyLine: PUNCH_NOTE_COPY_LINE };
}

/** Legal R13-10, word for word. The message holds no hours, names or counts. */
export const READY_PUSH = {
  title: 'Proctoring summary ready',
  body: "Open the app to view this week's summary.",
} as const;

export interface ReadyEmailInput {
  readonly unit: string;
  readonly start: string;
  readonly end: string;
  readonly link: string;
}

/** A plain app route that needs sign-in: no token, no person ID, no query (R13-10). */
export function summaryLink(
  base: string,
  unitId: string,
  weekKey: string,
  monthKey: string,
): string {
  const ok = /^https:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9._-]+)*$/.test(base);
  if (!ok || !/^[A-Za-z0-9_-]+$/.test(unitId)) throw new Error('The link parts are not valid.');
  return `${base}/summary/${unitId}/${weekKey}/${monthKey}`;
}

export function readyEmail(i: ReadyEmailInput): { subject: string; body: string } {
  const range = `${i.start}\u2013${i.end}`;
  return {
    subject: `Proctoring summary ready: ${i.unit}, ${range}`,
    body: `The proctoring summary for ${i.unit} for ${range} is ready. Sign in to view it: ${i.link}. This email contains no records.`,
  };
}

/** Legal R13-6 (c): the one content-free notice when a closed part changes. */
export const UPDATED_NOTICE = 'A proctoring summary you viewed has been updated.';

/** `2026-12` as `December 2026`, for the reminder. */
export function reminderMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August'];
  const rest = ['September', 'October', 'November', 'December'];
  return `${[...names, ...rest][Number(m) - 1]} ${y}`;
}

/** `2027-01-01` (a local date in the organization's zone) as `Friday, January 1, 2027`. */
export function reminderDeadline(localDate: string): string {
  const d = new Date(`${localDate}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}

/**
 * Legal L13-2, word for word: the optional P-51 reminder (off unless the organization turns it
 * on). It holds no hours, names or counts, and goes only to people with an active worker
 * membership at send time (Notifications, T2-010).
 */
export function monthEndReminder(i: { month: string; deadline: string; product: string }): {
  push: { title: string; body: string };
  email: { subject: string; body: string };
} {
  const body = `Enter the hours you actually worked in ${i.month} in your HR timesheet by ${i.deadline}. Your HR timesheet is the official record.`;
  return {
    push: { title: 'Timesheet reminder', body },
    email: {
      subject: `Timesheet reminder: ${i.month} hours due by ${i.deadline}`,
      body: `${body} ${i.product.charAt(0).toUpperCase()}${i.product.slice(1)} does not send hours to HR. Questions about your hours or the deadline go to your department or HR. This email contains no records.`,
    },
  };
}
