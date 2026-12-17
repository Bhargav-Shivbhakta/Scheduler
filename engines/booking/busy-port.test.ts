import { describe, expect, it } from 'vitest';
import type { BusyBlock } from '../rules';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import {
  bookingOf,
  codeOf,
  ctxOf,
  emptyBooking,
  iso,
  makeWorld,
  NOW,
  personOf,
  slotPath,
  START,
} from './testing.fakes';
import type { World } from './testing.fakes';

const port = (w: World) => createBookingPort(() => new Date(w.clock));
const run = <T>(
  w: World,
  fn: (tx: Parameters<Parameters<World['runtime']['transact']>[0]>[0]['tx']) => Promise<T>,
) => w.runtime.transact((s) => fn(s.tx));
const once = (from: number, to: number): BusyBlock => ({
  kind: 'once',
  startsAt: from,
  endsAt: to,
});
const ZONE = 'America/Los_Angeles';
const MIN = 60_000;

describe('BookingPort.replaceOwnBusy (1/2)', () => {
  it('replaces the busy times in every booking record of the worker', async () => {
    const w = makeWorld(['w1']);
    w.store.seed(bookingOf('w1', 't2'), emptyBooking({ version: 4 }));
    const blocks = [once(START, START + MIN)];
    await run(w, (tx) => port(w).replaceOwnBusy(tx, personOf('w1'), blocks));
    for (const t of ['t1', 't2']) {
      expect(w.store.at(bookingOf('w1', t))).toMatchObject({
        busyIntervals: blocks,
        updatedBy: 'w1',
        updatedAt: iso(NOW),
      });
    }
    expect(w.store.at(bookingOf('w1', 't2'))).toMatchObject({ version: 5 });
  });

  it('keeps assignments, enrolments and counts, and leaves a person without a record alone', async () => {
    const w = makeWorld(['w1', 'w2']);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    const before = w.store.at<{ assignments: unknown[] }>(bookingOf('w1'));
    await run(w, (tx) => port(w).replaceOwnBusy(tx, personOf('w1'), []));
    expect(w.store.at<{ assignments: unknown[] }>(bookingOf('w1'))?.assignments).toEqual(
      before?.assignments,
    );
    w.store.docs.delete(bookingOf('w2'));
    await run(w, (tx) => port(w).replaceOwnBusy(tx, personOf('w2'), [once(START, START + MIN)]));
    expect(w.store.at(bookingOf('w2'))).toBeUndefined();
  });
});

describe('BookingPort.replaceOwnBusy (2/2)', () => {
  it('validates the person path and every pattern', async () => {
    const w = makeWorld(['w1']);
    const call = (p: string, patterns: unknown) =>
      codeOf(run(w, (tx) => port(w).replaceOwnBusy(tx, p, patterns as BusyBlock[])));
    expect(await call('orgs/o1/people', [])).toBe('INVALID_INPUT');
    expect(await call(personOf('w1'), 'no')).toBe('INVALID_INPUT');
    expect(await call(personOf('w1'), [{ kind: 'once', startsAt: 5, endsAt: 1 }])).toBe(
      'INVALID_INPUT',
    );
    expect(
      await call(personOf('w1'), [
        { kind: 'weekly', isoWeekday: 9, startMinute: 0, endMinute: 10 },
      ]),
    ).toBe('INVALID_INPUT');
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ busyIntervals: [] });
  });
});

describe('BookingPort.heldSlotsOverlapping (1/2)', () => {
  async function held() {
    const w = makeWorld(['w1']);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    return w;
  }
  const ask = (w: World, block: BusyBlock) =>
    run(w, (tx) => port(w).heldSlotsOverlapping(tx, personOf('w1'), block, ZONE));

  it('[R-CLM-023] lists held slots a block overlaps, buffers included (T-18)', async () => {
    const w = await held();
    expect(await ask(w, once(START + 10 * MIN, START + 20 * MIN))).toEqual([slotPath(1)]);
    expect(await ask(w, once(START - 30 * MIN, START - 10 * MIN))).toEqual([slotPath(1)]);
    expect(await ask(w, once(START - 30 * MIN, START - 16 * MIN))).toEqual([]);
    expect(await ask(w, once(START + 76 * MIN, START + 90 * MIN))).toEqual([]);
  });

  it('[R-CLM-023] understands weekly patterns in the organization time zone', async () => {
    const w = await held();
    const wed = { kind: 'weekly', isoWeekday: 3, startMinute: 600, endMinute: 630 } as const;
    expect(await ask(w, wed)).toEqual([slotPath(1)]);
    expect(await ask(w, { ...wed, isoWeekday: 4 })).toEqual([]);
  });

  it('ignores slots that have already started, and returns nothing for a person with no record', async () => {
    const w = await held();
    w.clock = START + MIN;
    expect(await ask(w, once(START, START + 10 * MIN))).toEqual([]);
    w.store.docs.delete(bookingOf('w1'));
    expect(await ask(w, once(START, START + 10 * MIN))).toEqual([]);
  });
});

describe('BookingPort.heldSlotsOverlapping (2/2)', () => {
  async function held() {
    const w = makeWorld(['w1']);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    return w;
  }
  const ask = (w: World, block: BusyBlock) =>
    run(w, (tx) => port(w).heldSlotsOverlapping(tx, personOf('w1'), block, ZONE));

  it('reads only committed assignments, so busy data written in the same transaction changes nothing', async () => {
    const w = await held();
    const found = await run(w, async (tx) => {
      await port(w).replaceOwnBusy(tx, personOf('w1'), [once(START - 5 * MIN, START + 5 * MIN)]);
      return port(w).heldSlotsOverlapping(
        tx,
        personOf('w1'),
        once(START + 100 * MIN, START + 110 * MIN),
        ZONE,
      );
    });
    expect(found).toEqual([]);
  });

  it('validates the block, the zone and the path', async () => {
    const w = await held();
    expect(await codeOf(ask(w, { kind: 'once', startsAt: 9, endsAt: 1 }))).toBe('INVALID_INPUT');
    expect(
      await codeOf(
        run(w, (tx) =>
          port(w).heldSlotsOverlapping(tx, personOf('w1'), once(START, START + MIN), 'Mars/Base'),
        ),
      ),
    ).toBe('INVALID_INPUT');
    expect(
      await codeOf(
        run(w, (tx) => port(w).heldSlotsOverlapping(tx, 'bad', once(START, START + MIN), ZONE)),
      ),
    ).toBe('INVALID_INPUT');
  });
});
