import { useState } from 'react';
import type { Assignee, HostEvent, HostWindow } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button, GlassSurface } from '../../ds';
import { AttendeeRow } from './AttendeeRow';
import { ClosesLine, ExtendButton } from './ExtendButton';
import { Failure, Loading } from './StateViews';
import { useNow, usePolled, type Polled } from './host-hooks';
import { dateTimeText, eventIdOf } from './host-text';
import { HostError, YourTime } from './YourTime';
import { useMarkPresent } from './MarkFlow';
import { ConfirmSheet, NotRunCard } from './NotRun';
import { WalkInSheet } from './WalkInSheet';
import { phaseOf, POLL_MS } from './window-model';

interface CardState {
  readonly ev: HostEvent;
  readonly w: HostWindow;
  readonly tz: string;
  readonly now: number;
  readonly online: boolean;
  readonly phase: ReturnType<typeof phaseOf>;
  readonly people: readonly Assignee[];
  readonly view: Polled<{ window: HostWindow; assignees: readonly Assignee[] }>;
}

function Phase({ c, onConfirm }: { readonly c: CardState; readonly onConfirm: () => void }) {
  return (
    <>
      {c.phase === 'open' ? <ClosesLine w={c.w} tz={c.tz} now={c.now} /> : null}
      {c.phase === 'closed' ? (
        <p className="app-text">
          {fmt(S.host.checkin.closed, { when: dateTimeText(c.w.confirmBy, c.tz) })}
          <YourTime iso={c.w.confirmBy} tz={c.tz} inline />
        </p>
      ) : null}
      {c.phase === 'not_run' ? (
        <NotRunCard
          ev={{ ...c.ev, checkin: c.w }}
          tz={c.tz}
          offline={!c.online}
          onOpen={onConfirm}
        />
      ) : null}
      {!c.online ? <p className="app-muted">{S.host.checkin.offlineLine}</p> : null}
    </>
  );
}

function ViewState({ c }: { readonly c: CardState }) {
  const { view, tz, people } = c;
  return (
    <>
      {view.error === undefined ? null : view.data === undefined ? (
        <Failure error={view.error} onRetry={view.reload} />
      ) : (
        <HostError error={view.error} tz={tz} />
      )}
      {view.data === undefined && view.error === undefined ? <Loading /> : null}
      {view.data !== undefined && people.length === 0 ? (
        <p className="app-text">{S.host.checkin.noIsas}</p>
      ) : null}
    </>
  );
}

function People({ c, onMark }: { readonly c: CardState; readonly onMark: (a: Assignee) => void }) {
  const canMark = c.phase === 'open' || c.phase === 'closed' || c.phase === 'not_run';
  if (c.people.length === 0) return null;
  return (
    <ul className="app-plain" aria-label={fmt(S.host.checkin.isaList, { exam: c.ev.title })}>
      {c.people.map((a: Assignee) => (
        <AttendeeRow
          key={a.personId}
          a={a}
          tz={c.tz}
          canMark={canMark}
          offline={!c.online}
          examTitle={c.ev.title}
          onMark={onMark}
        />
      ))}
    </ul>
  );
}

function Actions({ c, onWalkIn }: { readonly c: CardState; readonly onWalkIn: () => void }) {
  return (
    <>
      {c.phase === 'open' ? (
        <div className="app-row">
          <a
            className="sc-btn sc-btn--primary"
            href={`#/host/checkin/${eventIdOf(c.ev.eventPath)}`}
          >
            {S.host.checkin.showCodes}
          </a>
          <ExtendButton ev={{ ...c.ev, checkin: c.w }} offline={!c.online} done={c.view.reload} />
        </div>
      ) : null}
      {c.phase !== 'before' && c.people.length > 0 ? (
        <Button variant="secondary" disabled={!c.online} onClick={onWalkIn}>
          {S.host.walkin.button}
        </Button>
      ) : null}
    </>
  );
}

function useCardState(ev: HostEvent): CardState {
  const { api, session } = useApp();
  const now = useNow(1000);
  const online = useOnline();
  const view = usePolled(() => api.hostView(ev.eventPath), POLL_MS, ev.eventPath);
  const w = view.data?.window ?? ev.checkin;
  const phase = phaseOf({ ...ev, checkin: w }, now);
  return {
    ev,
    w,
    tz: session.timeZone,
    now,
    online,
    phase,
    people: view.data?.assignees ?? [],
    view,
  };
}

function Sheets(props: {
  readonly c: CardState;
  readonly sheet: 'walkin' | 'confirm' | undefined;
  readonly onClose: () => void;
  readonly onChanged: () => void;
}) {
  const { c } = props;
  const saved = () => (c.view.reload(), props.onChanged());
  if (props.sheet === 'walkin')
    return (
      <WalkInSheet
        ev={c.ev}
        assignees={c.people}
        offline={!c.online}
        onClose={props.onClose}
        onSent={saved}
      />
    );
  if (props.sheet === 'confirm')
    return (
      <ConfirmSheet
        ev={c.ev}
        people={c.people}
        offline={!c.online}
        onClose={props.onClose}
        onSaved={saved}
      />
    );
  return null;
}

/**
 * The pinned check-in card (S2): the window, the countdown by the server-corrected clock, a row
 * per ISA, Show codes, +10 min and Someone else is here. It polls the audited host view at most
 * every 15 s while visible (R-UX-060, R-UX-073).
 */
// @rule R-UX-060
export function CheckInCard({
  ev,
  onChanged,
}: {
  readonly ev: HostEvent;
  readonly onChanged: () => void;
}) {
  const c = useCardState(ev);
  const [sheet, setSheet] = useState<'walkin' | 'confirm' | undefined>(undefined);
  const mark = useMarkPresent(ev, !c.online, c.view.reload);
  const id = eventIdOf(ev.eventPath);
  return (
    <GlassSurface
      as="section"
      strength="strong"
      className="app-pad app-stack"
      aria-labelledby={`pin-${id}`}
    >
      <h2 className="sc-heading" id={`pin-${id}`}>
        {ev.title}
      </h2>
      <p className="app-muted">{ev.locations.map((l) => `${l.building} · ${l.room}`).join(', ')}</p>
      <Phase c={c} onConfirm={() => setSheet('confirm')} />
      <ViewState c={c} />
      {mark.ui}
      <People c={c} onMark={mark.open} />
      <Actions c={c} onWalkIn={() => setSheet('walkin')} />
      <Sheets c={c} sheet={sheet} onClose={() => setSheet(undefined)} onChanged={onChanged} />
    </GlassSurface>
  );
}
