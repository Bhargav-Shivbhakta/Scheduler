import { useState } from 'react';
import type { HostEvent, HostWindow } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { HostError } from './YourTime';
import { timeLines } from './host-text';
import { leftText } from './window-model';

export function ClosesLine({
  w,
  tz,
  now,
}: {
  readonly w: HostWindow;
  readonly tz: string;
  readonly now: number;
}) {
  const t = timeLines(w.closesAt, tz);
  return (
    <div className="app-stack">
      <p className="app-text">
        {w.extended
          ? fmt(S.host.checkin.extended, { time: t.main })
          : fmt(S.host.checkin.closes, { time: t.main })}{' '}
        <strong>{leftText(w.closesAt, now)}</strong>
      </p>
      {t.device === undefined ? null : <p className="sc-card__meta app-device-time">{t.device}</p>}
    </div>
  );
}

/** +10 min: once only. After the first tap it is disabled, and "extended" shows (small behaviour 10). */
// @rule R-UX-074
export function ExtendButton({
  ev,
  offline,
  done,
}: {
  readonly ev: HostEvent;
  readonly offline: boolean;
  readonly done: () => void;
}) {
  const { api, session } = useApp();
  const action = useAction();
  const [tapped, setTapped] = useState(false);
  // Another host may extend while this screen is open: the polled window decides too.
  const used = tapped || ev.checkin.extended;
  const atEnd = Date.parse(ev.checkin.closesAt) >= Date.parse(ev.endsAt);
  const go = async () => {
    const out = await action.run(() => api.extend(ev.eventPath));
    if (out !== undefined) setTapped(true);
    if (out !== undefined || action.error === undefined) done();
  };
  const alreadyByOther = action.error?.code === 'ALREADY_EXTENDED';
  return (
    <div className="app-stack">
      <Button
        variant="secondary"
        disabled={used || atEnd || action.busy || offline || alreadyByOther}
        aria-label={`${S.host.checkin.extend}: ${S.host.checkin.extendName}`}
        onClick={() => void go()}
      >
        {S.host.checkin.extend}
      </Button>
      {atEnd && !used ? <p className="app-muted">{S.host.checkin.cantExtend}</p> : null}
      {action.error === undefined ? null : <HostError error={action.error} tz={session.timeZone} />}
    </div>
  );
}
