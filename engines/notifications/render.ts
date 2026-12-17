import { ACCESS_COPY, ACCESS_SLOTTED, endedEarlyKey } from './access-copy';
import { recordInvalid } from './errors';
import type { MailConfig, StaffingFacts } from './ports';
import { TEMPLATES } from './templates';
import type { OutboxDoc } from './types';

/** Fixed words for any message about a person's own record (Legal N10-1). */
export const PERSONAL_TITLE = 'You have an update about your shifts';
export const PERSONAL_BODY = 'Open Scheduler to see it.';

/** Legal's exact trial copy (docs/tasks/T2-017-trial-copy.md; `trial.footer`). */
export const TRIAL_SUBJECT_PREFIX = '[Trial] ';
export const TRIAL_FOOTER = 'This is a Quarters trial message. Nothing in it is official.';

export interface Rendered {
  readonly pushTitle: string;
  readonly pushBody: string;
  readonly subject: string;
  readonly text: string;
  readonly link: string;
}

type StaffingKind = 'slots_open' | 'unfilled_72' | 'unfilled_48' | 'unfilled_24' | 'slot_reopened';
type CoordinatorKind =
  | 'host_unfilled_24'
  | 'admin_unfilled_24'
  | 'host_slot_reopened'
  | 'host_event_changed'
  | 'host_event_cancelled'
  | 'review_overcap'
  | 'review_restore_skipped'
  | 'review_over_soft_limit'
  | 'review_kept_checked_in'
  | 'contest_decide_by'
  | 'contest_opened'
  | 'contest_escalated'
  | 'access_ending_admin';

const STAFFING_TITLE: Readonly<Record<StaffingKind, string>> = {
  slots_open: 'Slots are open',
  unfilled_72: 'Slots still need people',
  unfilled_48: 'Slots still need people',
  unfilled_24: 'Last day: slots still need people',
  slot_reopened: 'A slot reopened',
};

/** Coordinator and host notices: fixed sentences, no worker named, no minutes (Legal N10-1). */
const FIXED: Readonly<Record<CoordinatorKind, readonly [string, string]>> = {
  host_unfilled_24: ['A slot is still open', '1 or more slots are still open for your event.'],
  admin_unfilled_24: ['Slots are still open', 'An event in your unit still has open slots.'],
  host_slot_reopened: ['1 slot reopened', '1 slot reopened for your event.'],
  host_event_changed: ['Your event changed', 'An event you host was changed.'],
  host_event_cancelled: ['Your event was cancelled', 'An event you host was cancelled.'],
  review_overcap: ['You have an over-20 request to review', 'Open Scheduler to review it.'],
  review_restore_skipped: ['You have an allocation item to review', 'Open Scheduler to review it.'],
  review_over_soft_limit: ['You have an allocation item to review', 'Open Scheduler to review it.'],
  review_kept_checked_in: ['You have a shift item to review', 'Open Scheduler to review it.'],
  contest_opened: [
    'A correction request needs a decision',
    'A correction request was opened in your unit. Open Scheduler to review it before the due date.',
  ],
  contest_escalated: [
    'A correction request is overdue',
    'A correction request passed its decide-by time. Open Scheduler to follow up; nothing is decided automatically.',
  ],
  access_ending_admin: ['Access ends soon', 'Open Scheduler to review it.'],
  contest_decide_by: [
    'A contest needs a decision',
    'A contest is waiting for a decision. Open Scheduler to decide by the due date.',
  ],
};

/** Staffing: course, kind, day, time, room and how many are still needed (R-ALR-009). */
function staffingText(kind: StaffingKind, f: StaffingFacts): readonly [string, string] {
  return [
    `${STAFFING_TITLE[kind]}: ${f.course} ${f.kind}`,
    `${f.day} ${f.time}, room ${f.room}. ${f.needed} still needed.`,
  ];
}

/** The weekly summary says what the numbers are not (Legal N10-9). */
const SUMMARY_NOTE = 'Scheduled credit, not your timesheet; other campus jobs are not included.';
/**
 * Fixed sentences with `{slots}`, word for word from Legal (T2-011 A-1, T2-009 I9-2). A use case
 * may replace one through `MailConfig.copy` (the use-case pack names its own kind of access).
 */
export const DEFAULT_COPY: Readonly<Record<string, string>> = {
  no_checkin_recorded:
    'No check-in was recorded for {what}. If you were there, ask your host to mark you present by {confirmBy}, or ask for a correction by {contestBy}. This is not a timesheet and does not replace any university process.',
  removal_notice:
    'Your access in {unit} for {term} ended on {date}. Shifts released: {shifts}. If this is a mistake, contact your coordinator.',
  // The two outcomes of a correction request, as Legal worded them (L10-12): "upheld" must never
  // be shown, because a worker reads it as "my request was upheld".
  'contest_decided.present':
    'Your correction request was decided: you are now recorded as present.',
  'contest_decided.upheld':
    'Your correction request was decided: the record stays as no check-in. This is not a timesheet and does not replace any university process.',
  // Sent when the decide-by time passes; nothing is ever decided automatically (Legal round 4).
  contest_overdue:
    "Your correction request was not decided by its due date. Your record is unchanged, and nothing is decided automatically. Your organization's administrators have been told. If you have questions, contact your coordinator. This is not a timesheet and does not replace any university process.",
  ...ACCESS_COPY,
  // A released shift named for a former member, who can no longer open the app (Legal L10-15).
  'shift_released.former':
    'Shift released: {course}, {day}, {time}. If this is a mistake, contact your coordinator.',
};
/** The kinds whose sentence has `{slots}` that the facts port fills. */
export const SLOTTED: ReadonlySet<string> = new Set([
  'no_checkin_recorded',
  'removal_notice',
  ...ACCESS_SLOTTED,
]);

/**
 * The sentence key of a message: a decided contest has one sentence per outcome, and a shift
 * released to a former member has its own line, unless the same removal's notice already lists the
 * shift (`roster_removal`).
 */
// @rule R-NOT-044
export function copyKey(doc: OutboxDoc, former = false): string {
  if (doc.kind === 'contest_decided') return `contest_decided.${String(doc.data['outcome'])}`;
  if (doc.kind === 'access_ending_admin' && doc.data['count'] === 1)
    return 'access_ending_admin.one';
  if (doc.kind === 'access_endedEarly') return endedEarlyKey(doc.data['count']);
  if (doc.kind === 'shift_released' && former && doc.data['item'] !== 'roster_removal')
    return 'shift_released.former';
  return doc.kind;
}

/** True when the message's sentence has `{slots}` that the facts port must fill. */
export const needsSlots = (doc: OutboxDoc, former: boolean): boolean =>
  SLOTTED.has(doc.kind) || copyKey(doc, former) === 'shift_released.former';
/** Fixed lines some personal emails always carry, after any number lines. */
const NOTES: Readonly<Partial<Record<string, string>>> = { weekly_summary: SUMMARY_NOTE };

/** Fills `{slots}`; a missing value fails closed, so a half-filled notice is never sent. */
export function fillCopy(copy: string, slots: Readonly<Record<string, string>>): string {
  return copy.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const value = slots[name];
    if (value === undefined) throw recordInvalid('A notice value is missing.');
    return value;
  });
}

/** The notice sentence of a kind that has one, or nothing. */
function copyLine(i: RenderInput): readonly string[] {
  const key = copyKey(i.doc, i.former === true);
  const copy = i.config.copy?.[key] ?? DEFAULT_COPY[key];
  if (copy === undefined && i.doc.kind === 'contest_decided')
    throw recordInvalid('The correction outcome is not known.');
  return copy === undefined ? [] : [fillCopy(copy, i.slots ?? {})];
}

const footer = (c: MailConfig): string =>
  `\n\n--\nThis is a service message about your scheduled work. Privacy: ${c.privacyUrl}\nNotification settings: ${c.settingsUrl}`;

function linkFor(doc: OutboxDoc, c: MailConfig): string {
  const path = doc.data['path'];
  return typeof path === 'string' ? `${c.baseUrl}/go?path=${encodeURIComponent(path)}` : c.baseUrl;
}

export interface RenderInput {
  readonly doc: OutboxDoc;
  readonly config: MailConfig;
  readonly staffing?: StaffingFacts;
  /** Number-only lines for a personal email body. */
  readonly lines?: readonly string[];
  /** Values for the `{slots}` of the notice sentence. */
  readonly slots?: Readonly<Record<string, string>>;
  /** The recipient no longer holds the role; they get the longer notice lines. */
  readonly former?: boolean;
  /** The organization is a trial: add the `[Trial]` subject prefix and the footer (R-PRV-034). */
  readonly trial?: boolean;
}

/**
 * Renders a message at send time (R-NOT-017). Push titles and bodies and email subjects of a
 * `personal` message are fixed and content-free; its numbers appear only below the first line of
 * the email body. A `coordinator` message is fixed text and ignores any facts. Only `staffing`
 * text shows slot facts.
 */
// @rule R-PRV-034
export function render(i: RenderInput): Rendered {
  const cls = TEMPLATES[i.doc.kind].cls;
  const link = linkFor(i.doc, i.config);
  let title: string;
  let body: string;
  let details = '';
  if (cls === 'staffing') {
    if (i.staffing === undefined) throw recordInvalid('The slot facts are missing.');
    [title, body] = staffingText(i.doc.kind as StaffingKind, i.staffing);
  } else if (cls === 'personal') {
    [title, body] = [PERSONAL_TITLE, PERSONAL_BODY];
    const given = [...(i.lines ?? [])];
    const note = NOTES[i.doc.kind];
    const lines = [...given, ...(note === undefined ? [] : [note]), ...copyLine(i)];
    details = lines.map((l) => `\n${l}`).join('');
  } else {
    [title, body] = FIXED[i.doc.kind as CoordinatorKind];
    // A coordinator notice with a number and a unit name carries its sentence below the fixed lines.
    if (SLOTTED.has(i.doc.kind))
      details = copyLine(i)
        .map((l) => `\n${l}`)
        .join('');
  }
  const tail = i.trial === true ? `\n\n${TRIAL_FOOTER}` : '';
  const text = `${body}\nOpen: ${link}${details}${footer(i.config)}${tail}`;
  const mark = i.trial === true ? TRIAL_SUBJECT_PREFIX : '';
  return { pushTitle: `${mark}${title}`, pushBody: body, subject: `${mark}${title}`, text, link };
}
