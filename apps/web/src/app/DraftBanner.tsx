import { S } from '../copy';
import legal from '../legal-config.json';

/** True while the operator details and notices are placeholders that Legal has not approved. */
export const isDraft = (): boolean => legal.draft;

/** The visible "not for real data" banner (T-57). It stays until Legal sets the operator wording of P-58. It never shows once `legal.draft` is false. */
// @rule R-UX-051
export function DraftBanner() {
  if (!isDraft()) return null;
  return (
    <p className="app-draft" role="note">
      {S.legal.draftBanner}
    </p>
  );
}

/**
 * Which one banner a signed-in screen shows: in a trial organization only the trial banner, never
 * the draft banner as well (L3C-10); elsewhere the draft banner while it is still a draft.
 */
// @rule R-UX-092
export const bannerFor = (trial: boolean, draft: boolean): 'trial' | 'draft' | null =>
  trial ? 'trial' : draft ? 'draft' : null;
