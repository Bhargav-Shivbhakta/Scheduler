import { beforeEach, expect, it } from 'vitest';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';
import { eventKey, queueNotice, type AccessNotice } from './access-queue';

let rt: MemoryRuntime;
const KINDS: AccessNotice[] = [
  'access_welcome',
  'access_ending',
  'access_extended',
  'access_reopened',
  'access_endedEarly',
  'access_ending_admin',
];
const queue = (kind: AccessNotice) =>
  rt.transact((deps) =>
    queueNotice(deps, 'orgA', {
      kind,
      key: eventKey(kind),
      recipientId: 'workerA',
      unitId: 'u1',
      ...(kind === 'access_endedEarly' || kind === 'access_ending_admin' ? { count: 1 } : {}),
    }),
  );
const outbox = () => [...rt.docs.keys()].filter((k) => k.startsWith('orgs/orgA/outbox/'));

beforeEach(() => {
  rt = new MemoryRuntime();
  seedRuntime(rt);
});

it('[R-PRV-034] no access-window notice is queued in a trial org, and an ordinary org still queues them', async () => {
  for (const kind of KINDS) await queue(kind);
  const ordinary = outbox().length;
  expect(ordinary).toBeGreaterThan(0);
  for (const key of outbox()) rt.docs.delete(key);
  rt.put('orgs/orgA', { ...(rt.docs.get('orgs/orgA') as object), kind: 'trial' });
  for (const kind of KINDS) await queue(kind);
  expect(outbox()).toEqual([]);
});
