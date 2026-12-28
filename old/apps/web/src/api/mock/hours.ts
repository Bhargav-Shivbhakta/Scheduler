import { ApiError } from '../errors';
import type { Input, Output } from '../types';
import type { MockState } from './state';

const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString();

/** The four weeks of P-53, Monday to Monday in UTC (the mock has one zone and no DST). */
export function mockWeeks(now: number) {
  const d = new Date(now);
  const back = (d.getUTCDay() + 6) % 7;
  const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back);
  return [-7, 0, 7, 14].map((offset, i) => {
    const start = monday + offset * DAY;
    return { weekKey: `mock-w${i}`, weekStart: iso(start), weekEnd: iso(start + 7 * DAY) };
  });
}

/** `hours.mine`: this week by default; only the four offered weeks, anything else is refused. */
export function hoursMine(
  state: MockState,
  input: Input<'hours.mine'>,
  now: number,
): Output<'hours.mine'> {
  const weeks = mockWeeks(now);
  const week =
    input.weekKey === undefined ? weeks[1] : weeks.find((w) => w.weekKey === input.weekKey);
  if (week === undefined) throw new ApiError('INVALID_INPUT');
  const this_ = week === weeks[1];
  return {
    ...state.hours,
    weekKey: week.weekKey,
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    weeks: weeks.map(({ weekKey, weekStart }) => ({ weekKey, weekStart })),
    current: (weeks[1] as { weekKey: string }).weekKey,
    units: this_ ? state.unitHours : [],
    ...(this_ ? {} : { allocatedMinutes: 0, proctoringMinutes: 0 }),
  };
}
