import { useEffect, useRef, type ReactNode } from 'react';
import type { Role } from '../api/types';
import { S } from '../copy';
import { NavBar } from '../ds';
import { DraftBanner } from './DraftBanner';
import { Notice } from './Notice';
import { TrialBanner } from './TrialBanner';
import type { EndNotice } from './trial-end';
import { Sidebar, TabBar, titleFor } from './nav';
import { useOnline } from './online';

interface ShellProps {
  readonly path: string;
  readonly org: string;
  readonly roles: readonly Role[];
  readonly trial?: boolean;
  readonly end?: EndNotice | undefined;
  readonly children: ReactNode;
}

/** App frame: sidebar on wide screens, glass tab bar on phones, one h1 per screen. */
export function Shell({ path, org, roles, trial = false, end, children }: ShellProps) {
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const online = useOnline();
  useEffect(() => {
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [path]);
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
      <Sidebar path={path} org={org} roles={roles} />
      <div className="app-main">
        <TrialBanner show={trial} end={end} />
        <NavBar title={titleFor(path)} />
        <main id="main" ref={main} tabIndex={-1} className="sc-page">
          <div className="app-content">
            {online ? null : <Notice kind="error">{S.app.offline}</Notice>}
            {children}
          </div>
        </main>
        <footer className="app-footer">
          <DraftBanner />
        </footer>
        <TabBar path={path} />
      </div>
    </div>
  );
}
