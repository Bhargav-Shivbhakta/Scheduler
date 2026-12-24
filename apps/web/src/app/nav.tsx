import { S } from '../copy';
import { GlassSurface } from '../ds';
import { legalTitle } from '../screens/Legal';
import type { Role } from '../api/types';
import { Icon, type IconName } from './Icon';
import { roleOfPath } from './role';
import { RoleSwitcher } from './RoleSwitcher';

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

/** The professor's three tabs (T-69): Home, My exams, More. */
export const HOST_ROUTES: typeof ROUTES = [
  { path: '/host', label: S.host.nav.home, title: S.host.titles.home, icon: 'checkin' },
  { path: '/host/exams', label: S.host.nav.exams, title: S.host.titles.exams, icon: 'exams' },
  { path: '/host/more', label: S.host.nav.more, title: S.more.title, icon: 'more' },
];

const routesOf = (role: Role): typeof ROUTES => (role === 'host' ? HOST_ROUTES : ROUTES);

const SUB_TITLES: Readonly<Record<string, string>> = {
  '/busy': S.busy.title,
  '/prefs': S.prefs.title,
  '/calendar': S.calendar.title,
  '/records': S.records.title,
  ...legalTitle,
};

export function titleFor(path: string): string {
  if (path.startsWith('/notices/')) return S.notice.title;
  if (path.startsWith('/host')) return hostTitle(path);
  const own = ROUTES.find((r) => path === r.path || path.startsWith(`${r.path}/`));
  return own?.title ?? SUB_TITLES[path] ?? S.exams.title;
}

function hostTitle(path: string): string {
  if (path.startsWith('/host/checkin/')) return S.host.titles.codes;
  if (path.startsWith('/host/exams/')) return S.host.titles.detail;
  if (path === '/host/prefs') return S.host.titles.prefs;
  const own = HOST_ROUTES.find((r) => r.path === path);
  return own?.title ?? S.host.titles.denied;
}

/** The tab that stays highlighted for a page: sub-pages belong to More. */
function activeTab(path: string): string {
  const own = routesOf(roleOfPath(path)).find(
    (r) => path === r.path || (r.path !== '/host' && path.startsWith(`${r.path}/`)),
  );
  if (own !== undefined) return own.path;
  return path.startsWith('/host/checkin/')
    ? '/host'
    : roleOfPath(path) === 'host'
      ? '/host/more'
      : '/more';
}

function Links({ path }: { readonly path: string }) {
  const active = activeTab(path);
  return (
    <>
      {routesOf(roleOfPath(path)).map((r) => (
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
export function Sidebar(props: {
  readonly path: string;
  readonly org: string;
  readonly roles: readonly Role[];
}) {
  const { path, org, roles } = props;
  return (
    <GlassSurface as="aside" strength="strong" className="app-sidebar">
      <p className="sc-heading">{S.app.name}</p>
      <p className="app-muted">{org}</p>
      <nav aria-label={S.nav.label}>
        <ul>
          <Links path={path} />
        </ul>
      </nav>
      <RoleSwitcher roles={roles} current={roleOfPath(path)} />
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
