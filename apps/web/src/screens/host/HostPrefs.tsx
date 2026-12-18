import { useState } from 'react';
import { Notice } from '../../app/Notice';
import { IconLabel } from '../../app/IconLabel';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import { S } from '../../copy';
import { Failure, Loading } from './StateViews';

const REQUIRED = ['checkinOpen', 'notRun', 'examChanged'] as const;

type Muted = readonly string[];

function RequiredList() {
  return (
    <fieldset className="app-fieldset">
      <legend className="sc-heading">
        <IconLabel icon="bell">{S.host.prefs.required}</IconLabel>
      </legend>
      {REQUIRED.map((t) => (
        <label key={t} className="sc-check">
          <input type="checkbox" checked disabled readOnly />
          <span>
            {S.host.prefs.types[t]} <span className="app-muted">({S.host.prefs.note})</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Optional(props: { on: boolean; busy: boolean; onToggle: () => void }) {
  return (
    <fieldset className="app-fieldset">
      <legend className="sc-heading">
        <IconLabel icon="bell">{S.host.prefs.optional}</IconLabel>
      </legend>
      <label className="sc-check">
        <input type="checkbox" checked={props.on} disabled={props.busy} onChange={props.onToggle} />
        <span>
          {S.host.prefs.types.examReminder} <span className="app-muted">{S.host.prefs.soon}</span>
        </span>
      </label>
    </fieldset>
  );
}

function useToggle(muted: Muted | undefined, reload: () => void) {
  const { api } = useApp();
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const toggle = async () => {
    if (muted === undefined) return;
    const next = muted.includes('examReminder')
      ? muted.filter((t) => t !== 'examReminder')
      : [...muted, 'examReminder'];
    if ((await action.run(() => api.updatePrefs(next as never))) === undefined) return;
    setSaved(true);
    reload();
  };
  return { action, saved, toggle };
}

/**
 * Notification settings (S10): the required notices are listed and locked, the optional one is a
 * switch, and the quiet-hours line says when open-spot alerts wait. "Check-in is open" can never
 * be muted (R-UX-077).
 */
// @rule R-UX-077
export function HostPrefs() {
  const { api } = useApp();
  const list = useLoad(api.prefs);
  const { action, saved, toggle } = useToggle(list.data?.muted, list.reload);
  if (list.data === undefined)
    return list.error === undefined ? (
      <Loading />
    ) : (
      <Failure error={list.error} onRetry={list.reload} />
    );
  return (
    <>
      <p className="app-muted">{S.host.prefs.intro}</p>
      {action.error === undefined ? null : <Notice kind="error">{action.error.message}</Notice>}
      {saved && action.error === undefined ? <Notice kind="ok">{S.host.prefs.saved}</Notice> : null}
      <Optional
        on={!list.data.muted.includes('examReminder')}
        busy={action.busy}
        onToggle={() => void toggle()}
      />
      <RequiredList />
      <p className="app-text">{S.host.prefs.quiet}</p>
    </>
  );
}
