import type { ReactNode } from 'react';
import type { ExamState, HostEvent } from '../../api/types';
import { courseTone } from '../../course';
import { S } from '../../copy';
import { SlotCard, type SlotCardAction, type SlotStatus } from '../../ds';
import { formatRange } from '../../time';
import { DeviceTime } from '../DeviceTime';
import { placeOf } from '../place';

const BADGE: Readonly<Record<ExamState, SlotStatus>> = {
  posted: 'open',
  locked: 'locked',
  checkin_open: 'assigned',
  done: 'checked-in',
  cancelled: 'cancelled',
};

/** An exam of the professor's own on the design system's SlotCard: class colour chip, room, map. */
export function HostExamCard(props: {
  readonly ev: HostEvent;
  readonly tz: string;
  readonly actions?: readonly SlotCardAction[];
  readonly children?: ReactNode;
}) {
  const { ev, tz } = props;
  const first = ev.locations[0];
  return (
    <SlotCard
      name={ev.title}
      when={formatRange(ev.startsAt, ev.endsAt, tz)}
      {...(first === undefined ? {} : { place: placeOf(first) })}
      courseCode={ev.courseCode}
      courseTone={courseTone(ev.courseCode)}
      status={BADGE[ev.state]}
      statusLabel={S.host.exams.state[ev.state]}
      {...(props.actions === undefined ? {} : { actions: props.actions })}
    >
      <DeviceTime startsAt={ev.startsAt} endsAt={ev.endsAt} tz={tz} />
      {props.children}
    </SlotCard>
  );
}
