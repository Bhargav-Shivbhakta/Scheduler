import type { BusyBlock, BusyInput } from '../api/types';
import { fmt, S } from '../copy';
import { formatRange, minuteToClock, toMinuteOfDay, zonedToUtc } from '../time';

export interface BusyForm {
  readonly kind: 'once' | 'weekly';
  readonly date: string;
  readonly weekday: string;
  readonly start: string;
  readonly end: string;
}

export type BusyParse = { readonly input: BusyInput } | { readonly problem: string };

/** Turns the form into a times-only block. There is no reason field and never will be. */
export function parseBusy(form: BusyForm, tz: string): BusyParse {
  if (form.start === '' || form.end === '') return { problem: S.busy.needTimes };
  if (toMinuteOfDay(form.end) <= toMinuteOfDay(form.start))
    return { problem: S.busy.endBeforeStart };
  if (form.kind === 'weekly') {
    const weekday = Number(form.weekday);
    const startMinute = toMinuteOfDay(form.start);
    return { input: { kind: 'weekly', weekday, startMinute, endMinute: toMinuteOfDay(form.end) } };
  }
  if (form.date === '') return { problem: S.busy.needDate };
  const startsAt = zonedToUtc(form.date, form.start, tz);
  const endsAt = zonedToUtc(form.date, form.end, tz);
  return { input: { kind: 'once', startsAt, endsAt } };
}

export function describeBusy(block: BusyBlock, tz: string): string {
  if (block.kind === 'once') return formatRange(block.startsAt, block.endsAt, tz);
  return fmt(S.busy.weekly, {
    day: S.busy.days[block.weekday - 1] ?? '',
    start: minuteToClock(block.startMinute),
    end: minuteToClock(block.endMinute),
  });
}

/** The block's times without its id, so a removed block can be added back. */
export function stripId(block: BusyBlock): BusyInput {
  if (block.kind === 'once')
    return { kind: 'once', startsAt: block.startsAt, endsAt: block.endsAt };
  return {
    kind: 'weekly',
    weekday: block.weekday,
    startMinute: block.startMinute,
    endMinute: block.endMinute,
  };
}
