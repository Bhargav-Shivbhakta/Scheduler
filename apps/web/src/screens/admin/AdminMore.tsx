import { useApp } from '../../app/ctx';
import { viewsOf, HOME, type View } from '../../app/views';
import { S, fmt } from '../../copy';
import { Button } from '../../ds';
import { LegalLinks, useLegalText } from '../Legal';

const SWITCH = {
  worker: S.admin.more.asWorker,
  coordinator: S.admin.more.asCoordinator,
  org: S.admin.more.asOrg,
  owner: S.admin.more.asOrg,
} as const;

function Appearance() {
  const { mode, setMode } = useApp();
  return (
    <div className="app-row">
      <Button variant="secondary" aria-pressed={mode === 'light'} onClick={() => setMode('light')}>
        {S.more.themeLight}
      </Button>
      <Button variant="secondary" aria-pressed={mode === 'dark'} onClick={() => setMode('dark')}>
        {S.more.themeDark}
      </Button>
    </div>
  );
}

function Switch({ views }: { readonly views: readonly View[] }) {
  return (
    <nav aria-label={S.admin.more.switch}>
      <ul className="app-stack app-plain">
        {views.map((v) => (
          <li key={v}>
            <a className="app-link" href={`#${HOME[v]}`}>
              {SWITCH[v]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** More for the coordinator, org admin and owner: appearance, the accessibility statement, role switch and sign out. */
export function AdminMore() {
  const { session, signOut } = useApp();
  const text = useLegalText();
  const a11y = fmt(S.legal.a11y, { privacyContact: text.privacyContact });
  const others = viewsOf(session).filter((v) => v !== 'worker' || session.admin !== undefined);
  return (
    <div className="app-stack">
      <p className="app-text">{S.admin.more.intro}</p>
      <Appearance />
      <p className="app-text">{a11y}</p>
      <LegalLinks />
      {viewsOf(session).length > 1 ? <Switch views={others} /> : null}
      <Button variant="secondary" onClick={signOut}>
        {S.signin.signOut}
      </Button>
    </div>
  );
}
