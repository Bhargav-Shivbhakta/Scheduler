import { shiftNote } from '@scheduler/engine-reporting';
import type { ReportCopy, ShiftNoteInput } from '@scheduler/engine-reporting';

/** The product's name in the notices. A placeholder until the CEO names the product. */
export const PRODUCT_NAME = 'Scheduler';

/**
 * Legal R13-2 (b), word for word: on the summary screen, in row 1 of the CSV and in every report
 * that shows minutes. The summary is never a time record.
 */
export const notice = (product: string): string =>
  `Scheduled proctoring credit and check-in records from ${product}. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference.`;

/** Legal R13-7: no-show is never shown. `pending` has no Legal wording yet (flagged in T-59). */
export function reportCopy(product: string = PRODUCT_NAME): ReportCopy {
  return {
    notice: notice(product),
    filePrefix: 'proctoring-summary',
    statusLabels: {
      present: 'Checked in',
      missing: 'No check-in recorded',
      pending: 'Not recorded yet',
      contested: 'Under review (ISA asked for a correction)',
      corrected: 'Corrected by {role}',
    },
    canChange: 'Can still change until {date}',
    updated: 'Updated {date}',
    inUnitOnly: 'in {unit} only',
    generated: 'Generated {date}',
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

/**
 * P-51 reminder to ISAs two days before month end. No hours. PENDING LEGAL WORDING (the
 * organization turns it on; nothing sends it until Legal approves this text).
 */
export const monthEndReminderText = (month: string, deadline: string): string =>
  `Report your ${month} hours in your HR timesheet by ${deadline}.`;
