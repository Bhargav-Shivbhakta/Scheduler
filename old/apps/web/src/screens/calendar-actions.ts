import { useState } from 'react';
import { useApp } from '../app/ctx';
import { useAction, useLoad } from '../app/hooks';
import { S } from '../copy';

/** The feed address lives only in memory here: shown once, never stored or logged. */
export function useCalendar() {
  const { api } = useApp();
  const list = useLoad(api.prefs);
  const action = useAction();
  const [url, setUrl] = useState<string | undefined>(undefined);
  const [note, setNote] = useState<string | undefined>(undefined);
  const create = async () => {
    const r = await action.run(() => api.rotateCalendar());
    if (r === undefined) return;
    setUrl(r.url);
    setNote(undefined);
  };
  const revoke = async () => {
    if ((await action.run(() => api.revokeCalendar())) === undefined) return;
    setUrl(undefined);
    setNote(S.calendar.revoked);
    list.reload();
  };
  const copy = async () => {
    if (url === undefined) return;
    await navigator.clipboard.writeText(url).catch(() => undefined);
    setNote(S.calendar.copied);
  };
  const active = list.data?.calendarFeedActive === true || url !== undefined;
  return { list, action, url, note, active, create, revoke, copy };
}
