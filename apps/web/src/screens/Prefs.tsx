import { useState } from 'react';
import { PREF_TYPES, type PrefType } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction, useLoad } from '../app/hooks';
import { S } from '../copy';
import { Button } from '../ds';
import { IconLabel } from '../app/IconLabel';
import { registerDevice } from '../app/device';
import { usePush } from './push';

const pushText = {
  unsupported: S.prefs.pushUnsupported,
  granted: S.prefs.pushGranted,
  denied: S.prefs.pushDenied,
  default: S.prefs.pushIntro,
} as const;

function PushSection() {
  const push = usePush();
  const { api, push: port } = useApp();
  return (
    <section className="app-stack" aria-labelledby="push-h">
      <h2 className="sc-heading" id="push-h">
        <IconLabel icon="bell">{S.prefs.pushTitle}</IconLabel>
      </h2>
      <p className="app-text">{pushText[push.state]}</p>
      {push.state === 'default' ? (
        <Button
          block
          onClick={() =>
            void push.ask().then((s) => (s === 'granted' ? registerDevice(api, port) : undefined))
          }
        >
          {S.prefs.pushButton}
        </Button>
      ) : null}
    </section>
  );
}

function Required() {
  return (
    <fieldset className="app-fieldset">
      <legend className="sc-heading">
        <IconLabel icon="bell">{S.prefs.required}</IconLabel>
      </legend>
      {PREF_TYPES.required.map((t) => (
        <label key={t} className="sc-check">
          <input type="checkbox" checked disabled readOnly />
          <span>
            {S.prefs.types[t]} <span className="app-muted">({S.prefs.requiredNote})</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function usePrefs() {
  const { api } = useApp();
  const list = useLoad(api.prefs);
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const muted = list.data?.muted ?? [];
  const toggle = async (type: PrefType) => {
    const next = muted.includes(type) ? muted.filter((t) => t !== type) : [...muted, type];
    if ((await action.run(() => api.updatePrefs(next))) === undefined) return;
    setSaved(true);
    list.reload();
  };
  return { list, action, saved, muted, toggle };
}

export function Prefs() {
  const p = usePrefs();
  if (p.list.data === undefined && p.list.error === undefined) {
    return <p className="app-text">{S.app.loading}</p>;
  }
  return (
    <>
      <p className="app-muted">{S.prefs.intro}</p>
      {p.list.error === undefined ? null : <Notice kind="error">{p.list.error.message}</Notice>}
      {p.action.error === undefined ? null : <Notice kind="error">{p.action.error.message}</Notice>}
      {p.saved && p.action.error === undefined ? <Notice kind="ok">{S.prefs.saved}</Notice> : null}
      <fieldset className="app-fieldset">
        <legend className="sc-heading">
          <IconLabel icon="bell">{S.prefs.optional}</IconLabel>
        </legend>
        {PREF_TYPES.optional.map((t) => (
          <label key={t} className="sc-check">
            <input
              type="checkbox"
              checked={!p.muted.includes(t)}
              disabled={p.action.busy}
              onChange={() => void p.toggle(t)}
            />
            <span>{S.prefs.types[t]}</span>
          </label>
        ))}
      </fieldset>
      <Required />
      <PushSection />
    </>
  );
}
