import { useState } from 'react';
import type { HostEvent, HostLocation, HostOffering } from '../../api/types';
import { useApp } from '../../app/ctx';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { CancelSheet } from './CancelSheet';
import { ExamEditor } from './ExamEditor';
import { ExamRow, type Dialog } from './ExamRow';
import { Failure, Loading } from './StateViews';
import { usePolled } from './host-hooks';

const DAY = 86_400_000;

function Section(props: {
  readonly o: HostOffering;
  readonly events: readonly HostEvent[];
  readonly tz: string;
  readonly open: (d: Dialog) => void;
}) {
  const { o } = props;
  const own = props.events.filter((e) => e.offeringPath === o.offeringPath);
  return (
    <section
      className="app-stack"
      aria-label={fmt(S.host.exams.courseHeading, { course: o.courseCode })}
    >
      <h2 className="sc-heading">{`${o.courseCode} · ${o.title}`}</h2>
      {own.length === 0 ? (
        <p className="app-text">{fmt(S.host.exams.empty, { course: o.courseCode })}</p>
      ) : null}
      {own.map((e) => (
        <ExamRow key={e.eventPath} ev={e} tz={props.tz} offering={o} onAct={props.open} />
      ))}
      <Button
        variant="secondary"
        aria-label={`${S.host.exams.post}: ${o.courseCode}`}
        onClick={() => props.open({ kind: 'post', offering: o })}
      >
        {S.host.exams.post}
      </Button>
    </section>
  );
}

function Dialogs(props: {
  readonly dialog: Dialog | undefined;
  readonly rooms: readonly HostLocation[];
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { dialog, rooms } = props;
  if (dialog?.kind === 'cancel')
    return <CancelSheet ev={dialog.ev} onClose={props.onClose} onDone={props.onDone} />;
  if (dialog === undefined) return null;
  const existing = dialog.kind === 'change' ? { existing: dialog.ev } : {};
  return (
    <ExamEditor
      offering={dialog.offering}
      {...existing}
      rooms={rooms}
      onClose={props.onClose}
      onSaved={props.onDone}
    />
  );
}

function useMyExams() {
  const { api, now } = useApp();
  const [dialog, setDialog] = useState<Dialog | undefined>(undefined);
  const [rooms, setRooms] = useState<readonly HostLocation[]>([]);
  const offerings = usePolled(() => api.offerings(), 60_000);
  const list = usePolled(
    () =>
      api.listHosted({
        from: new Date(now() - 2 * DAY).toISOString(),
        to: new Date(now() + 400 * DAY).toISOString(),
      }),
    15_000,
  );
  const open = async (d: Dialog) => {
    if (d.kind !== 'cancel')
      setRooms(
        (await api.locations(d.offering.offeringPath.split('/offerings/')[0] ?? '')).locations,
      );
    setDialog(d);
  };
  return { dialog, setDialog, rooms, offerings, list, open };
}

/**
 * My exams (S7): each class with its exams, and Post, Change and Cancel where the server says
 * `canEdit`. The screen never works out "locked" from the device clock (R-UX-064).
 */
// @rule R-UX-064
export function MyExams() {
  const { session } = useApp();
  const { dialog, setDialog, rooms, offerings, list, open } = useMyExams();
  if (offerings.data === undefined && list.data === undefined) {
    const err = offerings.error ?? list.error;
    return err === undefined ? (
      <Loading />
    ) : (
      <Failure error={err} onRetry={() => (offerings.reload(), list.reload())} />
    );
  }
  const mine = offerings.data?.offerings ?? [];
  if (offerings.data !== undefined && mine.length === 0) {
    const unit = offerings.data.units[0]?.name ?? '';
    return <p className="app-text">{fmt(S.host.exams.noOfferings, { unit })}</p>;
  }
  return (
    <>
      {offerings.error === undefined ? null : (
        <Failure error={offerings.error} onRetry={offerings.reload} />
      )}
      {mine.map((o) => (
        <Section
          key={o.offeringPath}
          o={o}
          events={list.data?.events ?? []}
          tz={session.timeZone}
          open={(d) => void open(d)}
        />
      ))}
      <Dialogs
        dialog={dialog}
        rooms={rooms}
        onClose={() => setDialog(undefined)}
        onDone={() => (setDialog(undefined), list.reload())}
      />
    </>
  );
}
