import type { ExamKind, HostEvent, HostLocation, HostOffering } from '../../api/types';
import { S } from '../../copy';
import { draftOf, instantsOf, prefillFrom } from './prefill';

export interface Values {
  kind: ExamKind;
  date: string;
  start: string;
  end: string;
  rooms: readonly string[];
  inPerson: boolean;
  extra: string;
}

export function initial(
  existing: HostEvent | undefined,
  offering: HostOffering,
  rooms: readonly HostLocation[],
  now: number,
  tz: string,
): Values {
  if (existing !== undefined) {
    return {
      kind: existing.kind,
      ...draftOf(existing.startsAt, existing.endsAt, tz),
      rooms: existing.locations.map((l) => l.id),
      inPerson: existing.inPerson,
      extra: String(existing.extraIsas),
    };
  }
  const meetingRoom = rooms.find((r) => r.room === offering.meeting.room)?.id;
  return {
    kind: 'midterm',
    ...prefillFrom(offering, now, tz),
    rooms: meetingRoom === undefined ? [] : [meetingRoom],
    inPerson: true,
    extra: '0',
  };
}

export function problem(v: Values, tz: string): string | undefined {
  const { startsAt, endsAt } = instantsOf(v, tz);
  if (
    v.date === '' ||
    v.start === '' ||
    v.end === '' ||
    !(Date.parse(startsAt) < Date.parse(endsAt))
  )
    return S.host.editor.badTimes;
  return undefined;
}
