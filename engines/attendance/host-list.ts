import { parseEvent } from './load';
import type { EventRef } from './paths';
import { newWindow, parseWindow } from './window';
import { windowFields } from './window-view';
import type { WindowFields } from './window-view';
import { asRecord } from './validate';

export type HostExamState = 'posted' | 'locked' | 'checkin_open' | 'done' | 'cancelled';

export interface HostedTimes {
  readonly window: WindowFields;
  readonly state: HostExamState;
}

/**
 * The check-in window and the exam's state for a host's list, from the stored event and window
 * records (no transaction, no person). `done` is the end of the exam; `checkin_open` is the
 * window being open; a cancellation (also one being applied) is `cancelled` (R-API-054).
 */
// @rule R-API-054
export function hostedTimes(
  rawEvent: unknown,
  rawWindow: unknown,
  ref: EventRef,
  now: number,
): HostedTimes {
  const info = parseEvent(rawEvent, ref);
  const doc = rawWindow === undefined ? newWindow(ref, info, now) : parseWindow(rawWindow, ref);
  const window = windowFields(doc, info.endsAt, now, true);
  const cancelled = info.status === 'cancelled' || asRecord(rawEvent)?.['cancelling'] === true;
  let state: HostExamState = 'locked';
  if (cancelled) state = 'cancelled';
  else if (info.status === 'completed' || now >= info.endsAt) state = 'done';
  else if (info.status === 'scheduled') state = 'posted';
  else if (window.state === 'open') state = 'checkin_open';
  return { window, state };
}
