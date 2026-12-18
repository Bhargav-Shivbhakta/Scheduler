import { DraftBanner } from '../app/DraftBanner';
import { IconLabel } from '../app/IconLabel';
import { useOrg } from '../app/org';
import legal from '../legal-config.json';
import { fmt, S } from '../copy';
import { useTrialMode } from '../app/trial-mode';
import { trialNoticeVars } from '../app/trial-vars';
import { Blocks } from './TrialNotice';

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
  if (useTrialMode() && path !== '/accessibility') return <TrialLegal path={path} />;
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

/**
 * In the trial `/privacy` shows the current trial notice and `/ferpa` says there is no agreement:
 * the live-org texts are untrue there (Legal L17-16).
 */
// @rule R-PRV-034
function TrialLegal({ path }: { readonly path: LegalPath }) {
  const vars = trialNoticeVars();
  const [first, ...rest] = S.trial.notice.blocks;
  return (
    <div className="app-legal">
      <DraftBanner />
      {path === '/ferpa' ? (
        <p className="app-text">{S.legal.ferpaTrial}</p>
      ) : vars === undefined || first === undefined ? (
        <p className="app-text">{S.trial.notSetUp}</p>
      ) : (
        <Blocks blocks={rest} vars={vars} />
      )}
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
