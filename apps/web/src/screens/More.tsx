import { useEffect, useState } from 'react';
import { useApp } from '../app/ctx';
import { S } from '../copy';
import { Button } from '../ds';
import { IconLabel } from '../app/IconLabel';
import { RoleSwitcher } from '../app/RoleSwitcher';
import type { IconName } from '../app/Icon';
import { LegalLinks, useLegalText } from './Legal';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

/** Android's install prompt is kept only until the person taps Install. */
function useInstall(): (() => void) | undefined {
  const [event, setEvent] = useState<InstallEvent | undefined>(undefined);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  return event === undefined
    ? undefined
    : () => void event.prompt().then(() => setEvent(undefined));
}

export function Appearance() {
  const { mode, setMode } = useApp();
  return (
    <section className="app-stack" aria-labelledby="look-h">
      <h2 className="sc-heading" id="look-h">
        <IconLabel icon="appearance">{S.more.theme}</IconLabel>
      </h2>
      <div className="app-row">
        <Button
          variant="secondary"
          aria-pressed={mode === 'light'}
          onClick={() => setMode('light')}
        >
          {S.more.themeLight}
        </Button>
        <Button variant="secondary" aria-pressed={mode === 'dark'} onClick={() => setMode('dark')}>
          {S.more.themeDark}
        </Button>
      </div>
    </section>
  );
}

export function Install() {
  const install = useInstall();
  return (
    <section className="app-stack" aria-labelledby="install-h">
      <h2 className="sc-heading" id="install-h">
        <IconLabel icon="phone">{S.more.install}</IconLabel>
      </h2>
      <p className="app-text">{S.more.installIos}</p>
      <p className="app-text">{S.more.installAndroid}</p>
      {install === undefined ? null : (
        <Button block onClick={install}>
          {S.more.installButton}
        </Button>
      )}
    </section>
  );
}

const LINKS: readonly (readonly [string, string, IconName])[] = [
  ['#/busy', S.more.busy, 'busy'],
  ['#/prefs', S.more.prefs, 'bell'],
  ['#/calendar', S.more.calendar, 'calendar'],
  ['#/records', S.more.records, 'more'],
];

export function More() {
  const { signOut, session } = useApp();
  const legalText = useLegalText();
  return (
    <>
      <ul className="app-stack app-plain">
        {LINKS.map(([href, label, icon]) => (
          <li key={href}>
            <a className="app-link" href={href}>
              <IconLabel icon={icon}>{label}</IconLabel>
            </a>
          </li>
        ))}
      </ul>
      <RoleSwitcher roles={session.roles} current="worker" />
      <section className="app-stack" aria-labelledby="about-h">
        <h2 className="sc-heading" id="about-h">
          {S.more.group}
        </h2>
        <LegalLinks />
        <p className="app-muted">{legalText.contact}</p>
      </section>
      <Appearance />
      <Install />
      <Button variant="secondary" block onClick={signOut}>
        <IconLabel icon="signOut">{S.signin.signOut}</IconLabel>
      </Button>
    </>
  );
}
