/** Server-side audiences. Eligibility uses Rules on server-side data (R-ALR-007). */
export interface AudiencePage {
  readonly personIds: readonly string[];
  readonly next: string | null;
  /** True when the audience is not ready (an event still changing); the job tries again later. */
  readonly hold?: true;
}
export interface AudiencePort {
  eligibleWorkers(
    orgId: string,
    target: string,
    cursor: string | null,
    limit: number,
  ): Promise<AudiencePage>;
  activeWorkers(orgId: string, cursor: string | null, limit: number): Promise<AudiencePage>;
}
