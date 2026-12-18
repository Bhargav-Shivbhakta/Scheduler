import { ATTENDANCE_SLOTTED } from './render-attendance';
/** Values for the `{slots}` of the notice sentences. */
export const SLOTS: Readonly<Record<string, string>> = {
  what: 'CS 160, Wed, Mar 10',
  confirmBy: 'Thu, Mar 11, 11:00 AM',
  contestBy: 'Wed, Mar 31, 10:00 AM',
  unit: 'Computer Science',
  term: 'Spring 2027',
  date: 'Wed, Mar 10',
  shifts: 'Mar 12, Mar 19',
  course: 'CS 160',
  day: 'Wed, Mar 10',
  time: '10:00 AM to 11:00 AM',
  eventKind: 'final',
  until: 'Wed, Mar 10, 10:10 AM PST',
  decideBy: 'Thu, Mar 11, 10:00 AM PST',
  week: 'Mon, Mar 8',
  privacyContact: 'the privacy contact',
  product: 'the scheduling app',
  productCap: 'The scheduling app',
  startDate: 'Mon, Jan 5',
  endDate: 'Fri, May 21',
  TZ: 'PST',
  privacyLink: 'https://app.test/privacy',
  PRIVACY_CONTACT: 'the campus privacy office',
  n: '3',
};

/** Generic stand-ins for the use case's sentences of the T2-016 notices (the real ones are in the pack). */
export const ATTENDANCE_TEST_COPY: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    [...ATTENDANCE_SLOTTED].map((k) => [
      k,
      `Notice ${k} for {course} {eventKind} on {date} in {unit}`,
    ]),
  ),
  'checkin_open.push': 'Open for {course} {eventKind}',
};
const ATTENDANCE_KEYS = [
  'course',
  'eventKind',
  'date',
  'unit',
  'until',
  'confirmBy',
  'decideBy',
  'week',
  'privacyContact',
  'product',
  'productCap',
];
/** The keys the real facts adapter returns for each notice kind (anything else is refused). */
const SLOT_KEYS: Readonly<Record<string, readonly string[]>> = {
  no_checkin_recorded: ['what', 'confirmBy', 'contestBy'],
  removal_notice: ['unit', 'term', 'date', 'shifts'],
  shift_released: ['course', 'day', 'time'],
  ...Object.fromEntries([...ATTENDANCE_SLOTTED].map((k) => [k, ATTENDANCE_KEYS])),
  access_welcome: ['unit', 'product', 'startDate', 'TZ', 'endDate', 'privacyLink'],
  access_ending: ['unit', 'TZ', 'date'],
  access_extended: ['unit', 'TZ', 'date'],
  access_reopened: ['unit', 'TZ', 'date'],
  access_endedEarly: ['unit', 'TZ', 'date', 'shifts'],
  access_ended: ['unit', 'product', 'TZ', 'date', 'PRIVACY_CONTACT'],
  access_ending_admin: ['n', 'unit'],
};

/** What the real facts adapter returns for a kind; a kind it does not know is refused. */
export function slotValues(
  all: Readonly<Record<string, string>>,
  kind: string,
): Promise<Record<string, string>> {
  const keys = SLOT_KEYS[kind];
  if (keys === undefined) return Promise.reject(new Error('RECORD_INVALID: notice kind'));
  return Promise.resolve(Object.fromEntries(keys.map((k) => [k, all[k] as string])));
}
