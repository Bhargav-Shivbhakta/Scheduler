import { S } from '../copy';
import { GlassSurface } from '../ds';
import { legalTitle } from '../screens/Legal';
import { Icon, type IconName } from './Icon';

export const ROUTES: readonly {
  readonly path: string;
  readonly label: string;
  readonly title: string;
  readonly icon: IconName;
}[] = [
  { path: '/exams', label: S.nav.exams, title: S.exams.title, icon: 'exams' },
  { path: '/slots', label: S.nav.slots, title: S.slots.title, icon: 'slots' },
  { path: '/checkin', label: S.nav.checkin, title: S.checkin.title, icon: 'checkin' },
  { path: '/hours', label: S.nav.hours, title: S.hours.title, icon: 'hours' },
  { path: '/more', label: S.nav.more, title: S.more.title, icon: 'more' },
];

const SUB_TITLES: Readonly<Record<string, string>> = {
  '/busy': S.busy.title,
  '/prefs': S.prefs.title,
  '/calendar': S.calendar.title,
  '/records': S.records.title,
  ...legalTitle,
};

export function titleFor(path: string): string {
  if (path.startsWith('/notices/')) return S.notice.title;
  if (path.startsWith('/confirm/')) return S.enrolPage.title;
  const own = ROUTES.find((r) => path === r.path || path.startsWith(`${r.path}/`));
  return own?.title ?? SUB_TITLES[path] ?? S.exams.title;
}

/** The tab that stays highlighted for a page: sub-pages belong to More. */
function activeTab(path: string): string {
  const own = ROUTES.find((r) => path === r.path || path.startsWith(`${r.path}/`));
  return own?.path ?? '/more';
}

function Links({ path }: { readonly path: string }) {
  const active = activeTab(path);
  return (
    <>
      {ROUTES.map((r) => (
        <li key={r.path}>
          <a
            className="app-link"
            href={`#${r.path}`}
            aria-current={r.path === active ? 'page' : undefined}
          >
            <Icon name={r.icon} size={20} />
            <span className="app-link__text">{r.label}</span>
          </a>
        </li>
      ))}
    </>
  );
}

// @rule R-UX-015
export function Sidebar({ path, org }: { readonly path: string; readonly org: string }) {
  return (
    <GlassSurface as="aside" strength="strong" className="app-sidebar">
      <p className="sc-heading">{S.app.name}</p>
      <p className="app-muted">{org}</p>
      <nav aria-label={S.nav.label}>
        <ul>
          <Links path={path} />
        </ul>
      </nav>
    </GlassSurface>
  );
}

export function TabBar({ path }: { readonly path: string }) {
  return (
    <GlassSurface as="nav" strength="strong" className="sc-tabbar" aria-label={S.nav.label}>
      <ul className="app-tabs">
        <Links path={path} />
      </ul>
    </GlassSurface>
  );
}
