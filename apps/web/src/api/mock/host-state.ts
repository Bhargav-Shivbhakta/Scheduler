import type { AssigneeStatus, ExamKind, HostLocation, HostOffering, Role } from '../types';
import { LOCATIONS, UNITS, type Mutable } from './state';

/** Generated names only. No real person, address or ID exists in the mock (L3-18). */
export const MIN = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
export const HOST_ID = 'p-host1';
export const HOST_PREFIX = 'orgs/o1/units/u1/events/';

export interface Person {
  readonly personId: string;
  readonly displayName: string;
  /** false: the server refuses a walk-in for this person; the reason stays in `audit` only. */
  readonly eligible: boolean;
}

export interface AssigneeRec {
  readonly personId: string;
  status: AssigneeStatus;
  /** Where the record stood before Mark present, so Undo restores it exactly. */
  before?: AssigneeStatus;
  at?: string;
  method: 'none' | 'code' | 'host';
  afterStart: boolean;
  confirmedAt?: number;
  confirmedBy?: string;
  undone: boolean;
}

export interface HostRec {
  eventPath: string;
  offeringPath: string;
  title: string;
  courseCode: string;
  kind: ExamKind;
  unitId: string;
  startsAt: number;
  endsAt: number;
  locationIds: string[];
  inPerson: boolean;
  extraIsas: number;
  needed: number;
  version: number;
  cancelled: boolean;
  extended: boolean;
  firstCodeShownAt?: number;
  firstHostConfirmAt?: number;
  /** People the host answered "wasn't here" for; the coordinator decides (T-69). */
  notHere: string[];
  substitutions: Record<string, string>;
  assignees: AssigneeRec[];
}

export interface Disclosure {
  readonly kind: 'host_view' | 'walkin_search';
  readonly eventPath: string;
  readonly subjectIds: readonly string[];
  readonly recipientKind: 'school_official' | 'trial_participant';
  readonly basis: 'legitimate_educational_interest' | 'trial_consent';
  readonly purpose: 'exam_supervision';
  readonly at: number;
  views: number;
  readonly queryLength?: number;
}

export interface HostState {
  roles: readonly Role[];
  trial: boolean;
  people: Person[];
  events: HostRec[];
  offerings: HostOffering[];
  locations: HostLocation[];
  disclosures: Disclosure[];
  /** Server audit entries: codes and ids only. `walkin.refused` keeps its reason here. */
  audit: { action: string; at: number; detail?: string }[];
  coordinatorNotices: string[];
  searches: Record<string, number>;
  codeCalls: Record<string, number[]>;
  nextId: number;
}

export const ISAS: readonly Person[] = [
  { personId: 'p-ava', displayName: 'Ava Lee', eligible: true },
  { personId: 'p-ben', displayName: 'Ben Ortiz', eligible: true },
  { personId: 'p-cam', displayName: 'Cam Diaz', eligible: true },
  { personId: 'p-dev', displayName: 'Dev Rao', eligible: true },
  { personId: 'p-eli', displayName: 'Eli Kim', eligible: true },
  { personId: 'p-fay', displayName: 'Fay Nguyen', eligible: true },
  { personId: 'p-gus', displayName: 'Gus Park', eligible: true },
  { personId: 'p-hana', displayName: 'Hana Cole', eligible: true },
  { personId: 'p-ivo', displayName: 'Ivo Marsh', eligible: false },
  { personId: 'p-jo', displayName: 'Jo Vega', eligible: true },
];

export function hostLocations(): HostLocation[] {
  return Object.values(LOCATIONS).map((l, i) => ({ id: `loc${i + 1}`, ...l }));
}

const WEEK = (room: string, startMinute: number, endMinute: number) => ({
  weekday: 2,
  startMinute,
  endMinute,
  room,
});

export function hostOfferings(): HostOffering[] {
  const unit = UNITS[0] ?? { id: 'u1', name: 'Computer Science' };
  return [
    {
      offeringPath: 'orgs/o1/units/u1/offerings/cs150',
      courseCode: 'CS 150',
      title: 'Intro to Programming',
      unit,
      meeting: WEEK('GMCS 333', 540, 615),
    },
    {
      offeringPath: 'orgs/o1/units/u1/offerings/cs210',
      courseCode: 'CS 210',
      title: 'Data Structures',
      unit,
      meeting: WEEK('GMCS 214', 660, 735),
    },
  ];
}

export type Mut<T> = Mutable<T>;
