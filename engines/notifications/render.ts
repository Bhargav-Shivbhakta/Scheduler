import { linkFor } from './render-link';
import { DEFAULT_COPY } from './copy-default';
import { ACCESS_SLOTTED, endedEarlyKey } from './access-copy';
import { recordInvalid } from './errors';
import type { MailConfig, StaffingFacts } from './ports';
import { FIXED as FIXED_BASE } from './fixed-copy';
import {
  ATTENDANCE_SLOTTED,
  ATTENDANCE_TITLES,
  PUSH_COPY_KEYS,
  pushKey,
} from './render-attendance';
import { TEMPLATES } from './templates';
import { TRIAL_FOOTER, TRIAL_SUBJECT_PREFIX } from './trial-copy';

import type { OutboxDoc } from './types';

/** Fixed words for any message about a person's own record (Legal N10-1). */
export const PERSONAL_TITLE = 'You have an update about your shifts';
export const PERSONAL_BODY = 'Open Scheduler to see it.';

export interface Rendered {
  readonly pushTitle: string;
  readonly pushBody: string;
  readonly subject: string;
  readonly text: string;
  readonly link: string;
}

type StaffingKind = 'slots_open' | 'unfilled_72' | 'unfilled_48' | 'unfilled_24' | 'slot_reopened';
const STAFFING_TITLE: Readonly<Record<StaffingKind, string>> = {
  slots_open: 'Slots are open',
  unfilled_72: 'Slots still need people',
  unfilled_48: 'Slots still need people',
  unfilled_24: 'Last day: slots still need people',
  slot_reopened: 'A slot reopened',
};

/** Coordinator and host notices (fixed-copy.ts) plus the T2-016 attendance titles. */
const FIXED: Readonly<Record<string, readonly [string, string]>> = {
  ...FIXED_BASE,
  ...ATTENDANCE_TITLES,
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
export { DEFAULT_COPY };
/** The kinds whose sentence has `{slots}` that the facts port fills. */
export const SLOTTED: ReadonlySet<string> = new Set([
  'no_checkin_recorded',
  'removal_notice',
  ...ATTENDANCE_SLOTTED,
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
  if (copy === undefined && ATTENDANCE_SLOTTED.has(key))
    throw recordInvalid('The notice text is missing.');
  if (copy === undefined && i.doc.kind === 'contest_decided')
    throw recordInvalid('The correction outcome is not known.');
  return copy === undefined ? [] : [fillCopy(copy, i.slots ?? {})];
}

/** The one push title that shows the course and event (checkin_open); fails closed if unfilled. */
function pushLine(i: RenderInput, fallback: string): string {
  const copy = i.config.copy?.[pushKey(i.doc.kind)];
  return copy === undefined ? fallback : fillCopy(copy, i.slots ?? {});
}

const footer = (c: MailConfig): string =>
  `\n\n--\nThis is a service message about your scheduled work. Privacy: ${c.privacyUrl}\nNotification settings: ${c.settingsUrl}`;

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
    [title, body] = FIXED[i.doc.kind] as readonly [string, string];
    // A coordinator notice with a number and a unit name carries its sentence below the fixed lines.
    if (SLOTTED.has(i.doc.kind))
      details = copyLine(i)
        .map((l) => `\n${l}`)
        .join('');
  }
  if (PUSH_COPY_KEYS.has(i.doc.kind)) title = pushLine(i, title);
  const tail = i.trial === true ? `\n\n${TRIAL_FOOTER}` : '';
  const text = `${body}\nOpen: ${link}${details}${footer(i.config)}${tail}`;
  const mark = i.trial === true ? TRIAL_SUBJECT_PREFIX : '';
  return { pushTitle: `${mark}${title}`, pushBody: body, subject: `${mark}${title}`, text, link };
}
