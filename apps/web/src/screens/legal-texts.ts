import legal from '../legal-config.json';
import { fmt, S } from '../copy';

/** The product's name in the legal texts (T3-003's accessibility text names it "Quarters"). */
export const LEGAL_PRODUCT = 'Quarters';

/**
 * The legal texts. The university's name comes from the organization's configuration, the
 * operator and contact from `legal-config.json` (placeholders until Legal supplies them).
 */
export function legalTexts(universityName: string) {
  const vars = {
    operator: legal.operator,
    university: universityName,
    privacyContact: legal.privacyContact,
    PRIVACY_CONTACT: legal.privacyContact,
    product: LEGAL_PRODUCT,
  };
  return {
    notice: fmt(S.signin.notice, vars),
    contact: fmt(S.legal.contact, vars),
    /** The accessibility line, with the contact itself (never the whole contact sentence). */
    a11y: fmt(S.legal.a11y, vars),
    page: {
      '/privacy': fmt(S.signin.notice, vars),
      '/ferpa': fmt(S.legal.ferpaText, vars),
      '/accessibility': fmt(S.legal.accessibilityText, vars),
    } as const satisfies Readonly<Record<'/privacy' | '/ferpa' | '/accessibility', string>>,
  };
}
