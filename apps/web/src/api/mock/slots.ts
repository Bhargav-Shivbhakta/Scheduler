import { ApiError } from '../errors';
import type { Input, ListOpenResult, MySlot, Output, OverCapNumbers } from '../types';
import type { ExamRecord, MockState } from './state';

const HOUR = 3_600_000;
const WINDOW = 72 * HOUR;

export function listOpen(state: MockState): ListOpenResult {
  return {
    exams: state.exams.filter((r) => r.exam.spotsLeft > 0).map((r) => r.exam),
    surveysEnabled: state.surveysEnabled,
    pendingSurveys: state.pendingSurveys,
  };
}

const find = (state: MockState, eventPath: string): ExamRecord => {
  const record = state.exams.find((r) => r.exam.eventPath === eventPath);
  if (record === undefined) throw new ApiError('INVALID_INPUT');
  return record;
};

export function overCapNumbers(record: ExamRecord, state: MockState, now: number): OverCapNumbers {
  const start = Date.parse(record.exam.startsAt);
  return {
    ...state.hours,
    thisShiftMinutes: 120,
    newGradingMaxMinutes: 12 * 60,
    unitLabel: 'your department',
    expiresAt: new Date(Math.min(now + 24 * HOUR, start - 24 * HOUR)).toISOString(),
  };
}

function assign(record: ExamRecord, state: MockState, requested: boolean): MySlot {
  const { exam } = record;
  const slot: MySlot = {
    slotPath: `${exam.eventPath}/slots/s${state.nextId++}`,
    eventPath: exam.eventPath,
    title: exam.title,
    startsAt: exam.startsAt,
    endsAt: exam.endsAt,
    room: exam.room,
    state: requested ? 'requested' : 'assigned',
    lateFrom: new Date(Date.parse(exam.startsAt) - 24 * HOUR).toISOString(),
  };
  state.mine.push(slot);
  exam.spotsLeft -= 1;
  return slot;
}

export function claim(
  state: MockState,
  input: Input<'slots.claim'>,
  now: number,
): Output<'slots.claim'> {
  const record = find(state, input.eventPath);
  const mine = state.mine.find((s) => s.eventPath === input.eventPath);
  if (mine !== undefined) {
    return {
      slotPath: mine.slotPath,
      state: mine.state === 'requested' ? 'requested' : 'assigned',
      existing: true,
    };
  }
  if (Date.parse(record.exam.startsAt) <= now) throw new ApiError('EVENT_STARTED');
  if (record.behavior === 'ineligible')
    throw new ApiError('NOT_ELIGIBLE', { reason: 'TIME_CONFLICT' });
  if (record.behavior === 'lost' || record.exam.spotsLeft <= 0) {
    const similar = state.exams.filter(
      (r) => r !== record && r.exam.spotsLeft > 0 && r.behavior === 'normal',
    );
    record.exam.spotsLeft = 0;
    throw new ApiError('SLOT_TAKEN', { similar: similar.map((r) => r.exam) });
  }
  if (record.behavior === 'overcap') return overCap(record, state, input, now);
  const slot = assign(record, state, false);
  return { slotPath: slot.slotPath, state: 'assigned', existing: false };
}

function overCap(
  record: ExamRecord,
  state: MockState,
  input: Input<'slots.claim'>,
  now: number,
): Output<'slots.claim'> {
  const numbers = overCapNumbers(record, state, now);
  if (input.overCap === undefined) throw new ApiError('NEEDS_HOUR_REASON', { overCap: numbers });
  if (input.overCap.confirmedMaxGradingMinutes > numbers.newGradingMaxMinutes) {
    throw new ApiError('INVALID_INPUT');
  }
  const slot = assign(record, state, true);
  const request = { expiresAt: numbers.expiresAt, approvable: true };
  state.mine = state.mine.map((s) => (s === slot ? { ...s, request } : s));
  return {
    slotPath: slot.slotPath,
    state: 'requested',
    existing: false,
    expiresAt: numbers.expiresAt,
  };
}

export function drop(
  state: MockState,
  input: Input<'slots.drop'>,
  now: number,
): Output<'slots.drop'> {
  const slot = state.mine.find((s) => s.slotPath === input.slotPath);
  if (slot === undefined) return { slotPath: input.slotPath, late: false };
  if (Date.parse(slot.startsAt) <= now) throw new ApiError('EVENT_STARTED');
  state.mine = state.mine.filter((s) => s !== slot);
  const record = state.exams.find((r) => r.exam.eventPath === slot.eventPath);
  if (record !== undefined) record.exam.spotsLeft += 1;
  return { slotPath: slot.slotPath, late: now >= Date.parse(slot.lateFrom) };
}

export function hold(
  state: MockState,
  input: Input<'slots.hold'>,
  now: number,
): Output<'slots.hold'> {
  const record = state.exams.find((r) => input.slotPath.startsWith(r.exam.eventPath));
  if (!state.surveysEnabled || state.pendingSurveys <= 0) {
    throw new ApiError('HOLD_NOT_ALLOWED', { reason: 'NO_PENDING_SURVEY' });
  }
  if (record === undefined) throw new ApiError('INVALID_INPUT');
  if (Date.parse(record.exam.startsAt) - now > WINDOW) {
    throw new ApiError('HOLD_NOT_ALLOWED', { reason: 'OUTSIDE_WINDOW' });
  }
  return { holdUntil: new Date(now + 2 * 60_000).toISOString() };
}
