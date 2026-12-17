import { S } from '../copy';
import { GlassSurface } from '../ds';

export const ROUTES = [
  { path: '/exams', label: S.nav.exams, title: S.exams.title },
  { path: '/slots', label: S.nav.slots, title: S.slots.title },
  { path: '/checkin', label: S.nav.checkin, title: S.checkin.title },
  { path: '/hours', label: S.nav.hours, title: S.hours.title },
  { path: '/more', label: S.nav.more, title: S.more.title },
] as const;

const SUB_TITLES: Readonly<Record<string, string>> = {
  '/busy': S.busy.title,
  '/prefs': S.prefs.title,
  '/calendar': S.calendar.title,
};

export function titleFor(path: string): string {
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
            {r.label}
          </a>
        </li>
      ))}
    </>
  );
}

// @rule R-UX-015
export function Sidebar({ path, org }: { readonly path: string; readonly org: string }) {
  return (
    <div className="app-sidebar">
      <p className="sc-heading">{S.app.name}</p>
      <p className="app-muted">{org}</p>
      <nav aria-label={S.nav.label}>
        <ul>
          <Links path={path} />
        </ul>
      </nav>
    </div>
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
