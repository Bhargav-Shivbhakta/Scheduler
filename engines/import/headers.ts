import type { ImportKind } from './types';

/** Lower-case letters and digits only: "Class Nbr." and "class_nbr" are the same header. */
export const normalize = (header: string): string => header.toLowerCase().replace(/[^a-z0-9]/g, '');

export type CourseField =
  | 'subject'
  | 'catalog'
  | 'classNbr'
  | 'section'
  | 'component'
  | 'facultyId'
  | 'instructorEmail'
  | 'instructorName'
  | 'pattern'
  | 'timeStart'
  | 'timeEnd'
  | 'room'
  | 'enrollment'
  | 'mode';
export type RosterField =
  'displayName' | 'email' | 'classNbr' | 'section' | 'pattern' | 'timeStart' | 'timeEnd';
export type Field = CourseField | RosterField;

const COURSE: Record<CourseField, readonly string[]> = {
  subject: ['subject', 'subj'],
  catalog: ['catalog', 'catalognbr', 'catalognumber', 'catalogno'],
  classNbr: ['classnbr', 'classnumber', 'classno', 'classnum'],
  section: ['section', 'sect', 'classsection', 'sectionnumber'],
  component: ['component', 'comp', 'sectioncomponent'],
  facultyId: ['facultyid', 'instructorid', 'employeeid'],
  instructorEmail: ['instructoremail', 'facultyemail', 'email'],
  instructorName: ['instructor', 'instructorname', 'faculty', 'facultyname'],
  pattern: ['standardmeetingpattern', 'meetingpattern', 'days', 'mtgpat', 'pattern'],
  timeStart: ['timestart', 'starttime', 'mtgstart', 'start'],
  timeEnd: ['timeend', 'endtime', 'mtgend', 'end'],
  room: ['facilid', 'room', 'facility', 'location', 'roomnumber'],
  enrollment: ['totenrl', 'totalenrollment', 'enrollment', 'enrolled', 'headcount'],
  mode: ['mode', 'instructionmode'],
};
const ROSTER: Record<RosterField, readonly string[]> = {
  displayName: ['name', 'displayname', 'fullname', 'studentname', 'preferredname'],
  email: ['email', 'universityemail', 'emailaddress', 'campusemail'],
  classNbr: COURSE.classNbr,
  section: COURSE.section,
  pattern: COURSE.pattern,
  timeStart: COURSE.timeStart,
  timeEnd: COURSE.timeEnd,
};

const HOSTS: Record<'facultyId' | 'email', readonly string[]> = {
  facultyId: COURSE.facultyId,
  email: ['email', 'universityemail', 'emailaddress', 'instructoremail', 'facultyemail'],
};

export const fieldsFor = (kind: ImportKind): Record<string, readonly string[]> =>
  kind === 'roster' ? ROSTER : kind === 'hosts' ? HOSTS : COURSE;

/** Every header word any kind recognises; used to find the real header row (R-IMP-004). */
export const KNOWN_HEADERS: ReadonlySet<string> = new Set([
  ...Object.values(COURSE).flat(),
  ...Object.values(ROSTER).flat(),
  ...Object.values(HOSTS).flat(),
  'descr',
  'title',
  'description',
]);

/** The field a header means, or undefined when it is not recognised. */
export function fieldOf(kind: ImportKind, header: string): Field | undefined {
  const n = normalize(header);
  const found = Object.entries(fieldsFor(kind)).find(([, names]) => names.includes(n));
  return found?.[0] as Field | undefined;
}
