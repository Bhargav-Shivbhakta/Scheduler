import { DraftBanner } from '../app/DraftBanner';
import { IconLabel } from '../app/IconLabel';
import { useOrg } from '../app/org';
import legal from '../legal-config.json';
import { fmt, S } from '../copy';

export const LEGAL_PAGES = ['/privacy', '/ferpa', '/accessibility'] as const;
export type LegalPath = (typeof LEGAL_PAGES)[number];
export const isLegalPath = (path: string): path is LegalPath =>
  (LEGAL_PAGES as readonly string[]).includes(path);

export const legalTitle: Readonly<Record<LegalPath, string>> = {
  '/privacy': S.legal.privacy,
  '/ferpa': S.legal.ferpa,
  '/accessibility': S.legal.accessibility,
};

/**
 * The legal texts. The university's name comes from the organization's configuration, the
 * operator and contact from `legal-config.json` (placeholders until Legal supplies them).
 */
export function useLegalText() {
  const { universityName } = useOrg();
  const vars = {
    operator: legal.operator,
    university: universityName,
    privacyContact: legal.privacyContact,
  };
  return {
    notice: fmt(S.signin.notice, vars),
    contact: fmt(S.legal.contact, vars),
    privacyContact: legal.privacyContact,
    page: {
      '/privacy': fmt(S.signin.notice, vars),
      '/ferpa': fmt(S.legal.ferpaText, vars),
      '/accessibility': fmt(S.legal.accessibilityText, vars),
    } as const satisfies Readonly<Record<LegalPath, string>>,
  };
}

/** Privacy, FERPA and accessibility pages. Drafts show the banner until Legal approves them. */
export function LegalPage({ path }: { readonly path: LegalPath }) {
  const text = useLegalText();
  return (
    <div className="app-legal">
      <DraftBanner />
      <p className="app-text">{text.page[path]}</p>
      <p className="app-text">{text.contact}</p>
      <a className="app-link" href="#/more">
        <IconLabel icon="more">{S.legal.back}</IconLabel>
      </a>
    </div>
  );
}

/** The three links, used on sign-in and in More. */
export function LegalLinks() {
  const items = [
    ['/privacy', 'privacy'],
    ['/ferpa', 'records'],
    ['/accessibility', 'access'],
  ] as const;
  return (
    <ul className="app-stack app-plain">
      {items.map(([path, icon]) => (
        <li key={path}>
          <a className="app-link" href={`#${path}`}>
            <IconLabel icon={icon}>{legalTitle[path]}</IconLabel>
          </a>
        </li>
      ))}
    </ul>
  );
}
