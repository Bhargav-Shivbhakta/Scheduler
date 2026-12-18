import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { S } from '../copy';
import { useApp } from './ctx';
import { areaOf, mayUse, viewsOf } from './views';
import { NavBar } from '../ds';
import { bannerFor, DraftBanner, isDraft } from './DraftBanner';
import { Notice } from './Notice';
import { Sidebar, TabBar, titleFor } from './nav';
import { useOnline } from './online';

interface ShellProps {
  readonly path: string;
  readonly org: string;
  readonly children: ReactNode;
}

/** After a screen change, focus moves to the content (not on the first render). */
function useFocusOnNavigate(main: RefObject<HTMLElement | null>, path: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [path]);
}

function Banners(props: { readonly trial: boolean; readonly online: boolean }) {
  return (
    <>
      {props.trial ? <p className="app-trial">{S.trial.banner}</p> : null}
      {props.online ? null : <Notice kind="error">{S.app.offline}</Notice>}
    </>
  );
}

/** App frame: sidebar on wide screens, glass tab bar on phones, one h1 per screen. */
export function Shell({ path, org, children }: ShellProps) {
  const main = useRef<HTMLElement>(null);
  const online = useOnline();
  const { session } = useApp();
  const trial = session.admin?.orgKind === 'trial';
  const here = areaOf(path);
  const view = mayUse(session, here) ? here : (viewsOf(session)[0] ?? 'worker');
  const wide = view !== 'worker' ? ' app-content--wide' : '';
  useFocusOnNavigate(main, path);
  return (
    <div className="app-shell">
      <a
        className="app-skip"
        href="#/skip"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        {S.app.skip}
      </a>
      <Sidebar path={path} org={org} view={view} />
      <div className="app-main">
        <NavBar title={titleFor(path)} />
        <main id="main" ref={main} tabIndex={-1} className="sc-page">
          <div className={`app-content${wide}`}>
            <Banners trial={trial} online={online} />
            {children}
          </div>
        </main>
        <footer className="app-footer">
          {bannerFor(trial, isDraft()) === 'draft' ? <DraftBanner /> : null}
        </footer>
        <TabBar path={path} view={view} />
      </div>
    </div>
  );
}
