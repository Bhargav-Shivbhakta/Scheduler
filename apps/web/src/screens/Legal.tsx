import { IconLabel } from '../app/IconLabel';
import { fmt, S } from '../copy';

export const LEGAL_PAGES = ['/privacy', '/ferpa', '/accessibility'] as const;
export type LegalPath = (typeof LEGAL_PAGES)[number];
export const isLegalPath = (path: string): path is LegalPath =>
  (LEGAL_PAGES as readonly string[]).includes(path);

const vars = {
  operator: S.legal.operator,
  university: S.legal.university,
  privacyContact: S.legal.privacyContact,
};

export const legalTitle: Readonly<Record<LegalPath, string>> = {
  '/privacy': S.legal.privacy,
  '/ferpa': S.legal.ferpa,
  '/accessibility': S.legal.accessibility,
};

const legalText: Readonly<Record<LegalPath, string>> = {
  '/privacy': fmt(S.signin.notice, vars),
  '/ferpa': fmt(S.legal.ferpaText, vars),
  '/accessibility': fmt(S.legal.accessibilityText, vars),
};

/** The collection notice shown under the sign-in button. */
export const noticeText = (): string => fmt(S.signin.notice, vars);
export const contactText = (): string => fmt(S.legal.contact, vars);

/** Privacy, FERPA and accessibility pages (draft pending Legal, see `S.legal.draft`). */
export function LegalPage({ path }: { readonly path: LegalPath }) {
  return (
    <div className="app-legal">
      <p className="app-text">{legalText[path]}</p>
      <p className="app-text">{contactText()}</p>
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
