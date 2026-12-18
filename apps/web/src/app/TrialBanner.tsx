import { S } from '../copy';
import type { EndNotice } from './trial-end';

/**
 * Shown on every screen of a trial org. It has no close button and no way to hide it, and it is
 * separate from the draft banner (T2-017, TR-4, L3-15). Near the end it also carries the one
 * combined trial-end notice (L17-14).
 */
// @rule R-PRV-034
export function TrialBanner({
  show,
  end,
}: {
  readonly show: boolean;
  readonly end?: EndNotice | undefined;
}) {
  if (!show) return null;
  return (
    <>
      <p className="app-trial" role="note">
        {S.trial.banner}
      </p>
      {end === undefined ? null : (
        <p className="app-trial" role="note">
          <strong>{end.title}.</strong> {end.body} {S.trial.footer}
        </p>
      )}
    </>
  );
}
