import { useEffect, useState } from 'react';
import { useApp } from '../app/ctx';
import { S } from '../copy';
import { Button } from '../ds';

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

function Appearance() {
  const { mode, setMode } = useApp();
  return (
    <section className="app-stack" aria-labelledby="look-h">
      <h2 className="sc-heading" id="look-h">
        {S.more.theme}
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

function Install() {
  const install = useInstall();
  return (
    <section className="app-stack" aria-labelledby="install-h">
      <h2 className="sc-heading" id="install-h">
        {S.more.install}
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

const LINKS = [
  ['#/busy', S.more.busy],
  ['#/prefs', S.more.prefs],
  ['#/calendar', S.more.calendar],
] as const;

export function More() {
  const { signOut } = useApp();
  return (
    <>
      <ul className="app-stack app-plain">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <a className="app-link" href={href}>
              {label}
            </a>
          </li>
        ))}
      </ul>
      <Appearance />
      <Install />
      <Button variant="secondary" block onClick={signOut}>
        {S.signin.signOut}
      </Button>
    </>
  );
}
