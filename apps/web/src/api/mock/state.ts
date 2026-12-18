import type {
  BusyBlock,
  ExamLocation,
  HoursSummary,
  MySlot,
  OpenExam,
  PrefType,
  RequestOutcome,
  TesterRow,
  Unit,
  UnitHours,
} from '../types';

export const MOCK_CODE = '482913';
export const MOCK_TZ = 'America/Los_Angeles';
export const HOUR = 3_600_000;
export const iso = (ms: number): string => new Date(ms).toISOString();

/** The organization's locations data (generated names, no real map links). */
export const LOCATIONS: Readonly<Record<string, ExamLocation>> = {
  'GMCS 333': { building: 'Gateway Center', room: 'GMCS 333', mapUrl: map('Gateway Center') },
  'GMCS 214': { building: 'Gateway Center', room: 'GMCS 214', mapUrl: map('Gateway Center') },
  'GMCS 405': { building: 'Gateway Center', room: 'GMCS 405', mapUrl: map('Gateway Center') },
  'AL 101': { building: 'Arts Hall', room: 'AL 101', mapUrl: map('Arts Hall') },
  'SHW 105': { building: 'Science Hall West', room: 'SHW 105', mapUrl: map('Science Hall West') },
};
function map(building: string): string {
  return `https://maps.example.invalid/?q=${encodeURIComponent(building)}`;
}
const FALLBACK: ExamLocation = {
  building: 'Gateway Center',
  room: 'GMCS 333',
  mapUrl: map('Gateway Center'),
};
export const place = (room: string): ExamLocation => LOCATIONS[room] ?? FALLBACK;
export const courseOf = (title: string): string => title.split(', ').pop() ?? title;

/** The mock worker belongs to three departments. */
export const UNITS: readonly Unit[] = [
  { id: 'u1', name: 'Computer Science' },
  { id: 'u2', name: 'Mathematics' },
  { id: 'u3', name: 'Statistics' },
];
export const unitOf = (id: string): Unit => UNITS.find((u) => u.id === id) ?? (UNITS[0] as Unit);

export type Behavior = 'normal' | 'overcap' | 'lost' | 'ineligible';
export type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export interface ExamRecord {
  exam: Mutable<OpenExam>;
  behavior: Behavior;
}

export interface MockState {
  exams: ExamRecord[];
  mine: MySlot[];
  outcomes: RequestOutcome[];
  busy: BusyBlock[];
  muted: PrefType[];
  calendarActive: boolean;
  surveysEnabled: boolean;
  pendingSurveys: number;
  hours: HoursSummary;
  unitHours: UnitHours[];
  /** Courses the worker confirmed "not enrolled" for this term (P-42). */
  confirmedCourses: Set<string>;
  /** Offerings the worker confirmed through `enrolment.confirm`, as `<offering path>/<term>` (R-EXM-045). */
  confirmedOfferings: Set<string>;
  /** Push tokens registered through `devices.register`, and how many times it was called. */
  devices: Set<string>;
  deviceRegistrations: number;
  checkInAttempts: number[];
  nextId: number;
  /** The trial's notice and phone-code gates, and the owner's tester list. */
  trial: { ackRequired: boolean; phoneRequired: boolean; testers: TesterRow[] };
}

export interface MockOptions {
  surveys?: boolean;
  /** Extra screen states: `trialnotice`, `trialphone`, `outcomes`, `nocheckin`, `moved`, `changed`, `enrolment` (nothing confirmed yet). */
  scenarios?: readonly string[];
}
