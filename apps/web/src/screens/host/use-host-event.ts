import { useCallback } from 'react';
import { ApiError } from '../../api/errors';
import type { HostEvent } from '../../api/types';
import { useApp } from '../../app/ctx';
import { usePolled, type Polled } from './host-hooks';

const DAY = 86_400_000;

/**
 * One of the professor's own exams by the id in the address (`#/host/checkin/<id>`). Another
 * person's exam, or one that does not exist, gets the same refusal and never says whose it is.
 */
export function useHostEvent(eventId: string, everyMs: number): Polled<HostEvent> {
  const { api, now } = useApp();
  const load = useCallback(async () => {
    const t = now();
    const { events } = await api.listHosted({
      from: new Date(t - 2 * DAY).toISOString(),
      to: new Date(t + 400 * DAY).toISOString(),
    });
    const found = events.find((e) => e.eventPath.endsWith(`/${eventId}`));
    if (found === undefined) throw new ApiError('NOT_AUTHORIZED');
    return found;
  }, [api, now, eventId]);
  return usePolled(load, everyMs, eventId);
}
