import { fmt, S } from '../copy';
import { formatTrialEnd } from '../screens/trial-notice-model';

/** True while More → Privacy (the own-records download, T2-012) is live; the last sentence needs it. */
export const RECORDS_DOWNLOAD_LIVE = true;

const DAY = 86_400_000;

export interface EndNotice {
  readonly title: string;
  readonly body: string;
}

/**
 * The one combined trial-end notice (Legal L17-14), shown in the app with the timing of
 * `deletionNotice()`: from 7 days before the end when a mail provider is live, from 14 days
 * before when none is (the CEO then emails each tester). Without the records download the last
 * sentence is left out, on an explicit flag, never on a guess.
 */
// @rule R-PRV-033
export function endNotice(input: {
  readonly endsAtIso: string;
  readonly now: number;
  readonly providerLive: boolean;
  readonly downloadLive: boolean;
  readonly timeZone: string;
}): EndNotice | undefined {
  const ends = Date.parse(input.endsAtIso);
  const date = formatTrialEnd(input.endsAtIso, input.timeZone);
  if (Number.isNaN(ends) || date === undefined) return undefined;
  const left = ends - input.now;
  const inside = input.providerLive ? left <= 7 * DAY : left <= 14 * DAY;
  if (!inside) return undefined;
  const vars = { TRIAL_END_DATE: date };
  const body = input.downloadLive ? S.trial.endNotice.body : S.trial.endNotice.bodyNoDownload;
  return { title: fmt(S.trial.endNotice.title, vars), body: fmt(body, vars) };
}
