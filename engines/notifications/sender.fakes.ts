import { enqueue } from './enqueue';
import { runSender } from './sender';
import { EVENT_PATH, ORG, type World } from './testing.ports.fakes';
import type { OutboxDoc } from './types';

/** Queues one message for `pw1` (or another person) and returns its outbox path. */
export async function queue(
  w: World,
  kind = 'unfilled_72',
  extra: Record<string, unknown> = {},
  who = 'pw1',
): Promise<string> {
  const data: Record<string, string> = kind === 'unfilled_72' ? { path: EVENT_PATH } : {};
  await w.run((tx) =>
    enqueue(tx, ORG, { eventId: 'e1', kind, recipientId: who, unitId: 'u1', data, ...extra }, w),
  );
  return `orgs/${ORG}/outbox/e1_${kind}_${who}`;
}

export const doc = (w: World, path: string): OutboxDoc => w.store.at<OutboxDoc>(path) as OutboxDoc;
export const sendOnce = (w: World) => runSender(w.sender());
export const MINUTE = 60_000;
