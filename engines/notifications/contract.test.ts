import { expect, it } from 'vitest';
import { EVENT_PAYLOAD_FIELDS, matchesCatalog, type CatalogEventType } from '../audit';
import { payloadOf } from './catalog.fakes';
import { consumeDomainEvent } from './consumer';
import { ORG, World } from './testing.ports.fakes';

/** Cataloged for other engines (Booking reads it); Notifications makes no message from it. */
const IGNORED: readonly string[] = [
  'membership.changed',
  // For the Needs attention list (T2-015), which reads them; no message is made here.
  'attendance.markOnlyRun',
  'attendance.windowExtended',
  'attendance.notHereReported',
];
/** Handled, but they only clean up (devices, feed link), so no message is queued. */
const CLEANUP: readonly string[] = ['person.removed', 'attendance.confirmUndone'];
const types = Object.keys(EVENT_PAYLOAD_FIELDS) as CatalogEventType[];

it('[R-NOT-032] every cataloged event, built from the shared field list, is accepted and handled', async () => {
  for (const type of types) {
    const w = new World();
    const payload = payloadOf(type);
    expect(matchesCatalog(type, payload)).toBe(true);
    w.store.seed(`orgs/${ORG}/domainEvents/ev1`, { type, payload, at: 'x' });
    const deps = { now: w.now, newId: w.newId, run: w.run, directory: w.directory, log: w.log };
    const got = await consumeDomainEvent(deps, ORG, 'ev1');
    expect(got, type).toBe(IGNORED.includes(type) ? 'ignored' : 'applied');
    if (IGNORED.includes(type) || CLEANUP.includes(type)) continue;
    expect(
      w.outbox().length + w.store.paths(`orgs/${ORG}/notificationJobs/`).length,
      type,
    ).toBeGreaterThan(0);
  }
});
