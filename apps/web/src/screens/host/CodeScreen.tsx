import type { Assignee, HostEvent, HostWindow } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Body } from './CodeBody';
import { Banners, Controls, useIdleAndKeys, type Picker } from './CodeParts';
import { Denied, Failure, Loading } from './StateViews';
import { useHostEvent } from './use-host-event';
import { useCodeFeed } from './use-code-feed';
import { useWakeLock } from './wake-lock';
import { POLL_MS, phaseOf } from './window-model';
import { usePolled, type Polled } from './host-hooks';
import { useMarkPresent } from './MarkFlow';
import { usePersonPicker } from './person-picker';

function CodeArea(props: {
  readonly pick: Picker;
  readonly cur: Assignee;
  readonly feed: ReturnType<typeof useCodeFeed>;
  readonly online: boolean;
  readonly onMark: (a: Assignee) => void;
}) {
  const { pick, cur } = props;
  return (
    <>
      <p className="app-muted">
        {fmt(S.host.code.position, {
          n: pick.waiting.findIndex((p) => p.personId === cur.personId) + 1,
          total: pick.waiting.length,
        })}
      </p>
      <Body
        view={props.feed.view}
        name={cur.displayName}
        online={props.online}
        onRefresh={props.feed.refresh}
      />
      <Controls pick={pick} online={props.online} onMark={props.onMark} />
    </>
  );
}

function Status(props: {
  readonly view: Polled<{ assignees: readonly Assignee[]; window: HostWindow; cancelled: boolean }>;
  readonly gone: boolean;
  readonly open: boolean;
  readonly pick: Picker;
}) {
  const { view, gone, open, pick } = props;
  const loaded = view.data !== undefined;
  const people = view.data?.assignees ?? [];
  return (
    <>
      {view.error !== undefined && !loaded ? (
        <Failure error={view.error} onRetry={view.reload} />
      ) : null}
      {!loaded && view.error === undefined ? <Loading /> : null}
      {loaded && !gone && !open ? <p className="app-text">{S.host.code.closedNow}</p> : null}
      {loaded && !gone && open && pick.justIn === undefined && pick.current === undefined ? (
        <p className="app-text">
          {people.length === 0 ? S.host.checkin.noIsas : S.host.code.allIn}
        </p>
      ) : null}
    </>
  );
}

function Screen({ ev }: { readonly ev: HostEvent }) {
  const { api, session, now } = useApp();
  const online = useOnline();
  const view = usePolled(() => api.hostView(ev.eventPath), POLL_MS, ev.eventPath);
  const people = view.data?.assignees ?? [];
  const pick = usePersonPicker(people);
  const supported = useWakeLock();
  const mark = useMarkPresent(ev, !online, view.reload);
  const w = view.data?.window ?? ev.checkin;
  const open = phaseOf({ ...ev, checkin: w }, now()) === 'open';
  const personId = open && pick.current?.status === 'assigned' ? pick.current.personId : '';
  const feed = useCodeFeed(ev.eventPath, personId, online);
  const touch = useIdleAndKeys(pick.step);
  const gone = view.data?.cancelled === true;
  const showCode =
    open && !gone && pick.justIn === undefined && pick.current?.status === 'assigned';
  return (
    <div className="app-stack" onPointerDown={touch}>
      {supported ? null : <p className="app-muted">{S.host.code.wakeLock}</p>}
      <Banners
        gone={gone}
        online={online}
        w={w}
        tz={session.timeZone}
        justIn={pick.justIn}
        error={feed.error}
      />
      <Status view={view} gone={gone} open={open} pick={pick} />
      {showCode && pick.current !== undefined ? (
        <CodeArea pick={pick} cur={pick.current} feed={feed} online={online} onMark={mark.open} />
      ) : null}
      {mark.ui}
      <a className="sc-btn sc-btn--secondary" href="#/host">
        {S.host.code.back}
      </a>
    </div>
  );
}

/** The code screen (S3), full width on a solid surface: one ISA at a time, QR and PIN together. */
export function CodeScreen({ eventId }: { readonly eventId: string }) {
  const found = useHostEvent(eventId, 60_000);
  if (found.data === undefined && found.error === undefined) return <Loading />;
  if (found.data === undefined) {
    return found.error?.code === 'NOT_AUTHORIZED' ? (
      <Denied />
    ) : found.error === undefined ? null : (
      <Failure error={found.error} onRetry={found.reload} />
    );
  }
  return <Screen ev={found.data} />;
}
