import type { Unit } from './types-hours';

/** From the organization's locations data, resolved by the server for each exam. */
export interface ExamLocation {
  readonly building: string;
  readonly room: string;
  readonly mapUrl: string;
}

export interface OpenExam {
  readonly eventPath: string;
  /** A slot of this exam that a survey hold may reserve; null when none can be held. */
  readonly holdSlotPath: string | null;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly unit: Unit;
  readonly courseCode: string;
  readonly location: ExamLocation;
  readonly spotsLeft: number;
  readonly eligibility: { readonly ok: true } | { readonly ok: false; readonly reason: string };
}

export interface ListOpenResult {
  /** The worker's own units, even those with nothing open. Never anyone else's. */
  readonly units: readonly Unit[];
  readonly exams: readonly OpenExam[];
  readonly surveysEnabled: boolean;
  readonly pendingSurveys: number;
}

