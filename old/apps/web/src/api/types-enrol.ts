/** The worker's own "I'm not enrolled in this course this term" yes, by the full offering path (R-EXM-045). */
export interface EnrolmentIn {
  readonly offeringPath: string;
  readonly termId: string;
}
export interface EnrolmentStatusOut {
  readonly course: string;
  readonly termLabel: string;
  readonly confirmed: boolean;
}
export interface EnrolmentOut {
  readonly existing: boolean;
}
