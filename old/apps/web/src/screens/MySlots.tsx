import type { MySlot } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { courseTone } from '../course';
import { fmt, S } from '../copy';
import { SlotCard, type SlotCardAction, type SlotStatus } from '../ds';
import { formatRange } from '../time';
import { DropPanel } from './DropPanel';
import { MoveChoice } from './MoveChoice';
import { ChangeNote, Outcomes, SlotNote } from './slot-parts';
import { useSlotActions, type SlotActions } from './slot-actions';
import { DeviceTime } from './DeviceTime';
import { placeOf } from './place';
import { AddToCalendar } from './AddToCalendar';
import { ContestSheet } from './ContestSheet';
import { isClaimed } from './punch';
import { PunchNote } from './PunchNote';

const BADGE: Readonly<Partial<Record<MySlot['state'], SlotStatus>>> = {
  assigned: 'assigned',
  checked_in: 'checked-in',
  no_checkin: 'no-show',
};

interface RowProps {
  readonly slot: MySlot;
  readonly tz: string;
  readonly late: boolean;
  readonly a: SlotActions;
}

function calendarAction({ slot, a }: RowProps): SlotCardAction[] {
  if (!isClaimed(slot) || a.adding === slot.slotPath) return [];
  const label = fmt(S.calendar.addLabel, { title: slot.title });
  return [
    {
      label: S.calendar.add,
      ariaLabel: label,
      variant: 'secondary',
      onClick: () => a.setAdding(slot.slotPath),
    },
  ];
}

function actionsOf(props: RowProps): SlotCardAction[] {
  return [...calendarAction(props), ...dropActions(props)];
}

function dropActions({ slot, a }: RowProps): SlotCardAction[] {
  const own = a.asking === undefined;
  if ((slot.state === 'assigned' || slot.state === 'held') && own) {
    const label = fmt(S.slots.dropLabel, { title: slot.title });
    return [
      { label: S.slots.drop, ariaLabel: label, variant: 'secondary', onClick: () => a.ask(slot) },
    ];
  }
  if (slot.state === 'requested' && slot.request !== undefined) {
    return [
      { label: S.overcap.withdraw, variant: 'secondary', onClick: () => void a.withdraw(slot) },
    ];
  }
  if (slot.state === 'no_checkin') {
    const aria = fmt(S.slots.correctLabel, { title: slot.title });
    return [
      { label: S.slots.correct, ariaLabel: aria, onClick: () => a.setCorrecting(slot.slotPath) },
    ];
  }
  return [];
}

/** The sheets that open inside a slot's card: calendar, correction, move choice and drop. */
function Sheets({ slot, tz, late, a }: RowProps) {
  const dropping = a.asking === slot.slotPath;
  return (
    <>
      {a.adding === slot.slotPath ? (
        <AddToCalendar slot={slot} onClose={() => a.setAdding(undefined)} />
      ) : null}
      {a.correcting === slot.slotPath ? (
        <ContestSheet
          title={slot.title}
          busy={a.busy}
          onSend={(reason) => void a.correct(slot, reason)}
          onCancel={() => a.setCorrecting(undefined)}
        />
      ) : null}
      {slot.state === 'moved' ? <MoveChoice slot={slot} tz={tz} onDone={a.notify} /> : null}
      {dropping ? (
        <DropPanel
          title={slot.title}
          late={late}
          busy={a.busy}
          onConfirm={() => void a.drop(slot)}
          onCancel={a.keep}
        />
      ) : null}
    </>
  );
}

function SlotRow(props: RowProps) {
  const { slot, tz, a } = props;
  const dropping = a.asking === slot.slotPath;
  const badge = BADGE[slot.state];
  return (
    <SlotCard
      name={slot.title}
      when={formatRange(slot.startsAt, slot.endsAt, tz)}
      place={placeOf(slot.location)}
      courseCode={slot.courseCode}
      courseTone={courseTone(slot.courseCode)}
      {...(badge === undefined ? {} : { status: badge })}
      {...(slot.state === 'no_checkin' ? { statusLabel: S.slots.noCheckin } : {})}
      actions={dropping || slot.state === 'moved' ? [] : actionsOf(props)}
    >
      <DeviceTime startsAt={slot.startsAt} endsAt={slot.endsAt} tz={tz} />
      <ChangeNote slot={slot} tz={tz} />
      <SlotNote slot={slot} tz={tz} />
      {isClaimed(slot) ? <PunchNote slot={slot} tz={tz} /> : null}
      <Sheets {...props} />
    </SlotCard>
  );
}

// @rule R-UX-016
export function MySlots() {
  const { api, session, now } = useApp();
  const list = useLoad(api.listMine);
  const a = useSlotActions(list.reload);
  if (list.data === undefined && list.error === undefined) {
    return <p className="app-text">{S.app.loading}</p>;
  }
  const slots = list.data?.slots ?? [];
  return (
    <>
      {list.error === undefined ? null : <Notice kind="error">{list.error.message}</Notice>}
      {a.message === undefined ? null : <Notice kind={a.message.kind}>{a.message.text}</Notice>}
      <Outcomes items={list.data?.outcomes ?? []} />
      {list.data !== undefined && slots.length === 0 ? (
        <p className="app-text">{S.slots.empty}</p>
      ) : null}
      {slots.map((s) => (
        <SlotRow
          key={s.slotPath}
          slot={s}
          tz={session.timeZone}
          late={now() >= Date.parse(s.lateFrom)}
          a={a}
        />
      ))}
    </>
  );
}
