import { notAuthorized } from './errors';
import { TrialRefusal } from './trial-errors';
import type { OrgDoc } from './types';

export const MAX_TRIAL_DAYS = 120;
const DAY_MS = 86_400_000;

/** Where the code is running; the composition root fills it from env and `system/environment`. */
export interface RuntimeEnv {
  readonly quartersEnv: string;
  readonly projectId: string;
  readonly stagingProjects: readonly string[];
  /** `system/environment.kind`, or undefined when that document is missing. */
  readonly environmentKind: string | undefined;
}

const isDate = (v: unknown): v is Date => v instanceof Date && !Number.isNaN(v.getTime());

/**
 * `trialEndsAt` is required, and no more than 120 days after `trialStartsAt` and after `from`
 * (the seed run). Exactly 120 days is accepted; 120 days and one minute is not.
 */
// @rule R-PRV-032
export function trialDatesValid(
  org: Pick<OrgDoc, 'trialStartsAt' | 'trialEndsAt'>,
  from: Date,
): boolean {
  const { trialStartsAt: start, trialEndsAt: end } = org;
  if (!isDate(start) || !isDate(end) || !isDate(from)) return false;
  const limit = MAX_TRIAL_DAYS * DAY_MS;
  return (
    end > start &&
    end.getTime() - start.getTime() <= limit &&
    end.getTime() - from.getTime() <= limit
  );
}

/**
 * A trial org may sign people in without an agreement only on staging: the runtime says staging,
 * the project is on the staging list, `system/environment.kind` says staging, and the dates are
 * valid. A production project is refused whatever else is set (fail closed).
 */
// @rule R-PRV-032
export function requireTrialSignIn(org: OrgDoc, env: RuntimeEnv, now: Date): void {
  if (env.environmentKind === 'production') throw new TrialRefusal('ORG_INACTIVE');
  const onStaging =
    env.quartersEnv === 'staging' &&
    env.stagingProjects.includes(env.projectId) &&
    env.environmentKind === 'staging';
  if (!onStaging || org.kind !== 'trial' || org.status !== 'active')
    throw new TrialRefusal('ORG_INACTIVE');
  const end = org.trialEndsAt;
  const start = org.trialStartsAt;
  if (!isDate(end) || !isDate(start) || !trialDatesValid(org, start))
    throw new TrialRefusal('ORG_INACTIVE');
  if (now.getTime() >= end.getTime()) throw new TrialRefusal('ORG_INACTIVE');
}

export type TrialOffFeature =
  'imports' | 'surveys' | 'score' | 'overCap' | 'csvExport' | 'temporaryWorkers';

/**
 * Features a trial org never has: imports, surveys, the Score, over-20 requests, CSV exports and
 * temporary workers. Every server entry point for them calls this first; the answer is
 * NOT_AUTHORIZED with one plain sentence.
 */
// @rule R-PRV-032
// @rule R-IMP-030
export function refuseInTrial(org: Pick<OrgDoc, 'kind'> | undefined, what: TrialOffFeature): void {
  if (org?.kind === 'trial') throw notAuthorized(`${REFUSED[what]} is not available in a trial.`);
}

const REFUSED: Record<TrialOffFeature, string> = {
  imports: 'Importing files',
  surveys: 'Surveys',
  score: 'Scores',
  overCap: 'Requests above 20 hours',
  csvExport: 'CSV export',
  temporaryWorkers: 'Adding temporary workers',
};

/** A trial org's settings must keep surveys, the Score and over-20 requests off (gate item 7). */
// @rule R-PRV-032
export function requireTrialFeaturesOff(
  org: Pick<OrgDoc, 'surveysEnabled' | 'scoreEnabled' | 'overCapRequestsEnabled'>,
): void {
  if (
    org.surveysEnabled !== false ||
    org.scoreEnabled !== false ||
    org.overCapRequestsEnabled !== false
  )
    throw notAuthorized('Surveys, the Score and over-20 requests stay off in a trial.');
}

export type DeletionNotice = 'none' | 'notice' | 'banner';

/**
 * The deletion notice shown to testers: from 7 days before `trialEndsAt` when a mail provider is
 * live (the notice is also emailed); from 14 days before when none is, so the app itself carries
 * the text and the CEO emails each tester (TR-5 (a)). Exactly 14 or 7 days counts as inside.
 */
// @rule R-PRV-033
export function deletionNotice(endsAt: Date, now: Date, providerLive: boolean): DeletionNotice {
  const left = endsAt.getTime() - now.getTime();
  if (!providerLive && left <= 14 * DAY_MS) return 'banner';
  return left <= 7 * DAY_MS ? 'notice' : 'none';
}
