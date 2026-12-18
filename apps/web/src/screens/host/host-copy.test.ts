import { expect, it } from 'vitest';
import { ApiError } from '../../api/errors';
import { S } from '../../copy';
import legal from '../../legal-config.json';
import { legalTexts } from '../legal-texts';
import { hostErrorText } from './host-text';

const get = (path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], S);
const SPEC: readonly (readonly [string, string])[] = [
  ['host.checkin.openPopup', 'Check-in is open for {course} {exam}.'],
  ['host.checkin.closes', 'Check-in closes at {time}.'],
  ['host.checkin.left', '{n} min left'],
  ['host.checkin.extend', '+10 min'],
  ['host.checkin.extendName', 'Keep check-in open 10 more minutes'],
  ['host.checkin.extended', 'Extended once. Check-in now closes at {time}.'],
  ['host.checkin.cantExtend', "Check-in can't be extended past the exam's end."],
  ['host.checkin.closed', 'Check-in closed. You can still mark people present until {date time}.'],
  ['host.checkin.afterStart', 'Checked in at {time}, after the exam started'],
  ['host.code.hint', 'Scan with the {product} app: Check-in → Scan code.'],
  ['host.code.next', 'New code in {n} s'],
  ['host.code.changing', 'Code changing…'],
  ['host.code.expired', 'Code expired — Refresh'],
  ['host.code.refresh', 'Refresh'],
  ['host.code.refreshing', 'Refreshing…'],
  ['host.code.wakeLock', 'Keep your screen on while ISAs check in.'],
  [
    'host.code.offline',
    "You're offline, so codes can't refresh. Mark present also needs a connection. You can mark people present until {date time}.",
  ],
  ['host.code.checkedIn', 'Checked in at {time} ✓'],
  ['host.code.cancelled', 'This exam was cancelled.'],
  ['host.mark.title', 'Mark {name} present?'],
  [
    'host.mark.body',
    'This records that {name} was here for {exam}. Only mark people you saw here.',
  ],
  ['host.mark.reasons.device_problem', 'Phone or device problem'],
  ['host.mark.reasons.code_not_working', "Code didn't work"],
  ['host.mark.reasons.no_device', 'No phone with them'],
  ['host.mark.reasons.other', 'Other'],
  ['host.mark.undo', '{name} marked present. Undo'],
  ['host.mark.undone', 'Undone. {name} is not marked present.'],
  [
    'host.mark.undoExpired',
    "It's too late to undo. Ask your department coordinator to correct it.",
  ],
  ['host.walkin.button', 'Someone else is here'],
  ['host.walkin.step1', "Which assigned ISA isn't here?"],
  ['host.walkin.step2', 'Who came instead? Search the ISAs in {unit}.'],
  [
    'host.walkin.idCheck',
    "Ask to see their SDSU ID card, or another photo ID if they don't have it. Check only that the photo matches the person and the name matches the name shown here. Ask everyone who comes instead in the same way. Don't type, copy or photograph the card or any number on it, and don't look at other details on it.",
  ],
  [
    'host.walkin.attest',
    'I saw their photo ID in person. The photo matches this person and the name matches {walkIn}.',
  ],
  [
    'host.walkin.noId',
    "If they can't show a photo ID, don't confirm. Tell your department coordinator instead. Nothing changes for {absent} until the coordinator decides.",
  ],
  ['host.walkin.confirm', '{walkIn} is here instead of {absent}'],
  [
    'host.walkin.refused',
    "The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told.",
  ],
  ['host.notRun.card', 'Check-in not run. Confirm who was here by {date time}.'],
  ['host.notRun.was', 'Was here'],
  ['host.notRun.wasnt', "Wasn't here"],
  [
    'host.notRun.note',
    'Nobody is recorded as missing, because check-in didn\'t run. If you choose "Wasn\'t here", your department coordinator decides what is recorded.',
  ],
  ['host.exams.shortNotice', 'Short notice: there may not be enough ISAs for this exam.'],
  ['host.exams.locked', 'Locked. Ask your department coordinator to change it.'],
  ['host.exams.frozen', "This exam can't be changed once check-in opens."],
  [
    'host.exams.cancelBody',
    'Cancel {exam}? Assigned ISAs are told and their shifts are released. This is not a drop for them.',
  ],
  [
    'host.prefs.quiet',
    'Alerts about open spots wait until 7:00 AM, unless the exam is within 24 hours. Everyone gets them at the same time.',
  ],
  ['errors.ALREADY_EXTENDED', 'Check-in has already been extended once.'],
  ['errors.UNDO_EXPIRED', "It's too late to undo. Ask your department coordinator to correct it."],
  [
    'errors.WALKIN_NOT_ELIGIBLE',
    "The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told.",
  ],
  ['errors.CHECKIN_NOT_OPEN', "Check-in isn't open yet. It opens at {time}."],
  [
    'errors.CHECKIN_CLOSED',
    'Check-in has closed. You can still mark people present until {date time}.',
  ],
  [
    'host.errors.RATE_LIMITED_SEARCH',
    'Too many searches for this exam. Tell your department coordinator who came instead.',
  ],
  [
    'trial.banner',
    'Trial — not official. Departments still assign proctors the usual way. Hours here are not used for pay.',
  ],
  [
    'trial.editorNote',
    'This is a trial. Keep arranging proctors for this exam the usual way. No exam depends on this app.',
  ],
  [
    'legal.a11y',
    'Accessibility: we are working to meet WCAG 2.1 AA. If something is hard to use, tell us at {PRIVACY_CONTACT} and we will help you another way.',
  ],
  [
    'host.walkin.sent',
    'Sent to your department coordinator. {walkIn} is recorded for this shift only if they approve.',
  ],
  ['errors.EXTENSION_NOT_POSSIBLE', "Check-in can't be extended past the exam's end."],
  [
    'legal.accessibilityText',
    "We are working to make {product} meet WCAG 2.1 level AA on phones, tablets and computers. It has not yet had a full accessibility audit by a person using a screen reader, so some screens may still have barriers. If something is hard to use, tell {privacyContact}. Say which screen and what got in the way, and we will help you another way. Don't add any personal or health details.",
  ],
];

it.each(SPEC)("[R-UX-069] %s is Legal's text, word for word", (path, text) => {
  // "{date time}" in the spec is one value; the file calls it {when}.
  expect(get(path)).toBe(
    text.replace('{date time}', '{when}').replace('{privacy_contact}', '{privacyContact}'),
  );
});

/** "too late" is Legal's own wording for Undo; "late" as a label for a person is what is banned. */
const BANNED = /\b(no-?shows?|absent|missed|failed|tardy)\b|(?<!too )\blate\b/i;

it('[R-UX-069] no host, trial or walk-in sentence says no-show, absent, missed, failed, late or tardy', () => {
  const sentences: [string, string][] = [];
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') sentences.push([path, v]);
    else if (v !== null && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(S.host, 'host');
  walk(S.trial, 'trial');
  for (const code of [
    'ALREADY_EXTENDED',
    'EXTENSION_NOT_POSSIBLE',
    'UNDO_EXPIRED',
    'WALKIN_NOT_ELIGIBLE',
    'SUBSTITUTION_EXISTS',
    'CHECKIN_NOT_OPEN',
    'CHECKIN_CLOSED',
    'RECORD_INVALID',
    ...NEW_CODES,
  ] as const)
    sentences.push([`errors.${code}`, S.errors[code]]);
  expect(sentences.length).toBeGreaterThan(100);
  for (const [path, text] of sentences)
    expect(text.replace(/\{\w+\}/g, ''), path).not.toMatch(BANNED);
});

/** The server's attendance codes that had no sentence (T3-002 round 2). */
const NEW_CODES = [
  'NOT_ASSIGNED',
  'ALREADY_CHECKED_IN',
  'CORRECTION_DECIDED',
  'KEY_INVALID',
  'DECIDER_UNKNOWN',
  'ALREADY_DECIDED',
  'ENROLMENT_CONFIRMATION_REQUIRED',
] as const;

/**
 * Sentences the builder wrote that Legal has not seen. Each is a plain, neutral sentence, and
 * the list is kept so Legal can review them (R-UX-069). Delete a key from it once Legal signs it.
 */
const LEGAL_TO_CONFIRM = [
  'errors.NOT_ASSIGNED',
  'errors.ALREADY_CHECKED_IN',
  'errors.CORRECTION_DECIDED',
  'errors.KEY_INVALID',
  'errors.DECIDER_UNKNOWN',
  'errors.ALREADY_DECIDED',
  'host.mark.nothingToUndo',
  'host.notRun.reasonLegend',
  'host.notRun.chooseReason',
] as const;

it.each(LEGAL_TO_CONFIRM)(
  '[R-UX-069] %s is marked "Legal to confirm" and has no code word',
  (path) => {
    const text = String(get(path));
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/[A-Z]{3,}_[A-Z_]+|\{\w+\}/);
    expect(text.replace(/\{\w+\}/g, '')).not.toMatch(BANNED);
  },
);

it('[R-UX-069] ENROLMENT_CONFIRMATION_REQUIRED uses the sentence Legal approved for the ISA claim', () => {
  expect(S.errors.ENROLMENT_CONFIRMATION_REQUIRED).toBe(
    S.errors.NOT_ENROLLED_CONFIRMATION_REQUIRED,
  );
});

it("[R-UX-069] the accessibility line holds the contact itself, not the 'Questions about your data' sentence (Legal M2)", () => {
  const t = legalTexts('Example University');
  expect(t.a11y).toContain(legal.privacyContact);
  expect(t.a11y).not.toContain('Questions about your data');
  expect(t.a11y).not.toMatch(/\{\w+\}/);
  expect(t.page['/accessibility']).toContain(`tell ${legal.privacyContact}.`);
  expect(t.page['/accessibility']).toContain(
    'We are working to make Quarters meet WCAG 2.1 level AA',
  );
  expect(t.page['/accessibility']).not.toMatch(/\{\w+\}/);
});

const WHEN = '2026-12-16T18:25:00Z';
const TZ = 'America/Los_Angeles';

it.each([
  'ALREADY_EXTENDED',
  'EXTENSION_NOT_POSSIBLE',
  'UNDO_EXPIRED',
  'WALKIN_NOT_ELIGIBLE',
  'SUBSTITUTION_EXISTS',
  'CHECKIN_NOT_OPEN',
  'CHECKIN_CLOSED',
  'RECORD_INVALID',
  ...NEW_CODES,
  'RATE_LIMITED',
  'WINDOW_CLOSED',
  'NOT_AUTHORIZED',
  'EVENT_CHANGING',
  'VERSION_CONFLICT',
  'EVENT_LOCKED',
  'EVENT_STARTED',
  'NETWORK',
  'UNKNOWN',
] as const)(
  '[R-UX-069] %s shows its own sentence on a host screen: no raw code, no unfilled braces, no reason',
  (code) => {
    const text = hostErrorText(new ApiError(code, { at: WHEN }), TZ, 'search', {
      walkIn: 'Fay Nguyen',
      absent: 'Ava Lee',
    });
    expect(text).not.toContain(code);
    expect(text).not.toMatch(/[A-Z]{3,}_[A-Z_]+|\{\w+\}/);
    expect(text).toMatch(/[.]$/);
  },
);

it("[R-UX-069] check-in refusals name their time in the organization's zone; a missing time drops the clause", () => {
  expect(hostErrorText(new ApiError('CHECKIN_NOT_OPEN', { at: WHEN }), TZ)).toBe(
    "Check-in isn't open yet. It opens at 10:25 AM PST.",
  );
  expect(hostErrorText(new ApiError('CHECKIN_CLOSED', { at: WHEN }), TZ)).toBe(
    'Check-in has closed. You can still mark people present until Wed, Dec 16, 10:25 AM PST.',
  );
  expect(hostErrorText(new ApiError('CHECKIN_NOT_OPEN'), TZ)).toBe("Check-in isn't open yet.");
  expect(hostErrorText(new ApiError('RATE_LIMITED'), TZ, 'search')).toBe(
    S.host.errors.RATE_LIMITED_SEARCH,
  );
  expect(hostErrorText(new ApiError('NOT_AUTHORIZED'), TZ)).toBe("This exam isn't one of yours.");
});
