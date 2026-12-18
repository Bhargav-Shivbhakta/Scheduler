import { RoleSwitcher } from '../../app/RoleSwitcher';
import { IconLabel } from '../../app/IconLabel';
import { useApp } from '../../app/ctx';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Appearance } from '../More';
import { LegalLinks, useLegalText } from '../Legal';

/** The professor's More: notifications, the role switcher, appearance, legal links, sign out. */
export function HostMore() {
  const { session, signOut } = useApp();
  const legal = useLegalText();
  return (
    <>
      <ul className="app-stack app-plain">
        <li>
          <a className="app-link" href="#/host/prefs">
            <IconLabel icon="bell">{S.more.prefs}</IconLabel>
          </a>
        </li>
      </ul>
      <RoleSwitcher roles={session.roles} current="host" />
      <section className="app-stack" aria-labelledby="host-about-h">
        <h2 className="sc-heading" id="host-about-h">
          {S.host.more.group}
        </h2>
        <LegalLinks />
        <p className="app-muted">{legal.contact}</p>
        <p className="app-muted">{fmt(S.legal.a11y, { privacyContact: legal.contact })}</p>
      </section>
      <Appearance />
      <Button variant="secondary" block onClick={signOut}>
        <IconLabel icon="signOut">{S.signin.signOut}</IconLabel>
      </Button>
    </>
  );
}
