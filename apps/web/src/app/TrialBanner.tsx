import { S } from '../copy';

/**
 * Shown on every screen of a trial org. It has no close button and no way to hide it, and it is
 * separate from the draft banner (T2-017, TR-4, L3-15).
 */
// @rule R-PRV-034
export function TrialBanner({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p className="app-trial" role="note">
      {S.trial.banner}
    </p>
  );
}
