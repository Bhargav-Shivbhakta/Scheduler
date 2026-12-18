import { useEffect, useRef } from 'react';
import type { Assignee, HostWindow } from '../../api/types';
import { Notice } from '../../app/Notice';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { formatTime } from '../../time';
import { dateTimeText } from './host-text';
import { HostError, YourTime } from './YourTime';
import type { useCodeFeed } from './use-code-feed';
import type { usePersonPicker } from './person-picker';

const IDLE_MS = 2 * 60_000;

/** Goes home after 2 idle minutes; arrow keys step to the next or previous ISA unless a sheet or field has the keyboard. */
export function useIdleAndKeys(step: (by: number) => void): () => void {
  const idle = useRef<number | undefined>(undefined);
  const stepRef = useRef(step);
  stepRef.current = step;
  const touch = () => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => (window.location.hash = '/host'), IDLE_MS);
  };
  useEffect(() => {
    touch();
    const on = (e: KeyboardEvent) => {
      touch();
      const busy =
        document.querySelector('[role="dialog"]') !== null ||
        /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName);
      if (busy) return;
      if (e.key === 'ArrowRight') stepRef.current(1);
      if (e.key === 'ArrowLeft') stepRef.current(-1);
    };
    document.addEventListener('keydown', on);
    return () => {
      window.clearTimeout(idle.current);
      document.removeEventListener('keydown', on);
    };
  }, []);
  return touch;
}

export type Picker = ReturnType<typeof usePersonPicker>;

export function Banners(props: {
  readonly gone: boolean;
  readonly online: boolean;
  readonly w: HostWindow;
  readonly tz: string;
  readonly justIn: Assignee | undefined;
  readonly error: ReturnType<typeof useCodeFeed>['error'];
}) {
  const { gone, online, w, tz, justIn, error } = props;
  return (
    <>
      {!online ? (
        <Notice kind="info">
          {fmt(S.host.code.offline, { when: dateTimeText(w.confirmBy, tz) })}
          <YourTime iso={w.confirmBy} tz={tz} inline />
        </Notice>
      ) : null}
      {gone ? <Notice kind="error">{S.host.code.cancelled}</Notice> : null}
      {error === undefined || gone ? null : <HostError error={error} tz={tz} />}
      {justIn === undefined ? null : (
        <Notice kind="ok">
          {fmt(S.host.code.checkedIn, { time: formatTime(justIn.at ?? w.opensAt, tz) })}
          <YourTime iso={justIn.at ?? w.opensAt} tz={tz} inline />
        </Notice>
      )}
    </>
  );
}

export function Controls(props: {
  readonly pick: Picker;
  readonly online: boolean;
  readonly onMark: (a: Assignee) => void;
}) {
  const { pick, online } = props;
  const few = pick.waiting.length < 2;
  return (
    <div className="app-row">
      <Button variant="secondary" disabled={few} onClick={() => pick.step(-1)}>
        {S.host.code.prev}
      </Button>
      <Button variant="secondary" disabled={few} onClick={() => pick.step(1)}>
        {S.host.code.nextIsa}
      </Button>
      <Button
        variant="secondary"
        disabled={!online}
        onClick={() => props.onMark(pick.current as Assignee)}
      >
        {S.host.checkin.markPresent}
      </Button>
    </div>
  );
}
