import { S } from '../copy';
import { GlassSurface } from '../ds';
import { legalTitle } from '../screens/Legal';
import { ADMIN_ROUTES, ADMIN_SUB_TITLES, NAV_LABEL, type RouteItem } from './admin-nav';
import { Icon, type IconName } from './Icon';
import { areaOf, type View } from './views';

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

export const routesFor = (view: View): readonly RouteItem[] =>
  view === 'worker' ? ROUTES : ADMIN_ROUTES[view];

export function titleFor(path: string): string {
  if (path.startsWith('/notices/')) return S.notice.title;
  const area = areaOf(path);
  if (area !== 'worker') {
    const tab = ADMIN_ROUTES[area].find((r) => r.path === path);
    return tab?.title ?? ADMIN_SUB_TITLES[path] ?? ADMIN_ROUTES[area][0]?.title ?? S.exams.title;
  }
  const own = ROUTES.find((r) => path === r.path || path.startsWith(`${r.path}/`));
  return own?.title ?? SUB_TITLES[path] ?? S.exams.title;
}

/** The tab that stays highlighted for a page: sub-pages belong to More. */
function activeTab(path: string, routes: readonly RouteItem[]): string {
  const own = routes.find((r) => path === r.path || path.startsWith(`${r.path}/`));
  if (own !== undefined) return own.path;
  const area = areaOf(path);
  if (area === 'coordinator') return '/admin/people';
  return routes[routes.length - 1]?.path ?? '/more';
}

function Links({ path, view }: { readonly path: string; readonly view: View }) {
  const routes = routesFor(view);
  const active = activeTab(path, routes);
  return (
    <>
      {routes.map((r) => (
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
  readonly view: View;
}) {
  const { path, org, view } = props;
  return (
    <GlassSurface as="aside" strength="strong" className="app-sidebar">
      <p className="sc-heading">{S.app.name}</p>
      <p className="app-muted">{org}</p>
      <nav aria-label={NAV_LABEL[view]}>
        <ul>
          <Links path={path} view={view} />
        </ul>
      </nav>
    </GlassSurface>
  );
}

export function TabBar({ path, view }: { readonly path: string; readonly view: View }) {
  return (
    <GlassSurface as="nav" strength="strong" className="sc-tabbar" aria-label={NAV_LABEL[view]}>
      <ul className="app-tabs">
        <Links path={path} view={view} />
      </ul>
    </GlassSurface>
  );
}
