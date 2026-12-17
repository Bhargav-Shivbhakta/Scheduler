import { describe, expect, it } from 'vitest';
import { readEventAssignments, readUnitDrops, unwrapRead } from './admin-reads';
import type { ReadDeps, ReadResult } from './admin-reads';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import {
  codeOf,
  ctxOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const admin = ctxOf('a1', 'unit_admin');
const T1 = { termId: 't1' };
const raw = <T>(w: World, fn: (d: ReadDeps) => Promise<ReadResult<T>>) =>
  w.runtime.transact((s) => fn({ tx: s.tx, auditTx: s.auditTx, now: s.now, newId: s.newId }));
/** Like the callable: commit first, then throw a refusal. */
const read = async <T>(w: World, fn: (d: ReadDeps) => Promise<ReadResult<T>>) =>
  unwrapRead(await raw(w, fn));
const reads = (w: World) => trailDocs(w.store).audit.filter((a) => a['action'] === 'read');

describe('audited admin reads', () => {
  it('[R-SEC-053] a unit admin reads assignments, and the read is logged naming each person', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    const rows = await read(w, (d) => readEventAssignments(admin, EVENT_PATH, d));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.slotPath === slotPath(1))).toMatchObject({ assigneeId: 'w1' });
    expect(reads(w)).toHaveLength(1);
    const log = JSON.stringify(reads(w)[0]);
    expect(log).toContain('w1');
    expect(log).toContain('school_official');
  });

  it('[R-SEC-053] a worker, a host and another organization are refused, and each refusal is logged', async () => {
    const w = makeWorld(['w1'], 1);
    const who = [ctxOf('w1'), ctxOf('h1', 'host'), ctxOf('a1', 'unit_admin', 'o2')];
    for (const c of who)
      expect(await codeOf(read(w, (d) => readEventAssignments(c, EVENT_PATH, d)))).toBe(
        'NOT_AUTHORIZED',
      );
    const denied = trailDocs(w.store).audit.filter((a) => a['action'] === 'read.denied');
    expect(denied.map((a) => a['actorId']).sort()).toEqual(['h1', 'w1']);
    const foreign = w.store.paths('orgs/o2/audit/').map((p) => w.store.at(p));
    expect(foreign).toMatchObject([{ actorId: 'a1', action: 'read.denied', target: 'orgs/o2' }]);
    expect(denied[0]).toMatchObject({ target: EVENT_PATH, categories: ['bookings'] });
    expect(reads(w)).toHaveLength(0);
  });
});

describe('audited admin reads (2)', () => {
  it('[R-SEC-053] an admin who has not passed the second factor is refused and logged too', async () => {
    const w = makeWorld(['w1'], 1);
    const noMfa = { ...ctxOf('a1', 'worker'), mfaRequired: true };
    expect(await codeOf(read(w, (d) => readEventAssignments(noMfa, EVENT_PATH, d)))).toBe(
      'MFA_REQUIRED',
    );
    expect(trailDocs(w.store).audit).toMatchObject([{ action: 'read.denied', actorId: 'a1' }]);
  });

  it('[R-SEC-053] a malformed request or caller throws and logs nothing', async () => {
    const w = makeWorld(['w1'], 1);
    const bad = read(w, (d) => readEventAssignments(null, EVENT_PATH, d));
    expect(await codeOf(bad)).toBe('INVALID_INPUT');
    expect(trailDocs(w.store).audit).toHaveLength(0);
  });

  it('[R-SEC-053] an unassigned event has no people to disclose, so it logs nothing', async () => {
    const w = makeWorld(['w1'], 1);
    const rows = await read(w, (d) => readEventAssignments(admin, EVENT_PATH, d));
    expect(rows[0]).toMatchObject({ assigneeId: null });
    expect(rows[0]?.hostIds).toEqual([]);
    expect(reads(w)).toHaveLength(0);
  });
});

describe('audited drop reads', () => {
  it('[R-SEC-053] a unit admin reads the drop history, logged; others are refused', async () => {
    const w = makeWorld(['w1'], 1);
    expect((await read(w, (d) => readUnitDrops(admin, UNIT_PATH, T1, d))).rows).toEqual([]);
    expect(reads(w)).toHaveLength(0);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await releaseSlot(ctxOf('w1'), slotPath(1), w.runtime);
    const { rows: drops } = await read(w, (d) => readUnitDrops(admin, UNIT_PATH, T1, d));
    expect(drops).toHaveLength(1);
    expect(drops[0]).toMatchObject({ personId: 'w1', late: false });
    expect(JSON.stringify(reads(w)[0])).toContain('w1');
    const refused = read(w, (d) => readUnitDrops(ctxOf('w1'), UNIT_PATH, T1, d));
    expect(await codeOf(refused)).toBe('NOT_AUTHORIZED');
    const denied = trailDocs(w.store).audit.filter((a) => a['action'] === 'read.denied');
    expect(denied).toMatchObject([{ actorId: 'w1', target: UNIT_PATH }]);
    w.store.seed(`${UNIT_PATH}/drops/bad`, { personId: 5, termId: 't1' });
    expect(await codeOf(read(w, (d) => readUnitDrops(admin, UNIT_PATH, T1, d)))).toBe(
      'RECORD_INVALID',
    );
  });
});

describe('audited drop reads (2)', () => {
  it('[R-SEC-053] pages a history of more than 500 drops by term, never throwing', async () => {
    const w = makeWorld(['w1'], 1);
    const drop = (termId: string) => ({
      eventId: 'e1',
      slotId: 's1',
      personId: 'w1',
      unitId: 'u1',
      termId,
      at: '2027-03-01T00:00:00.000Z',
      late: false,
    });
    for (let n = 0; n < 520; n += 1)
      w.store.seed(`${UNIT_PATH}/drops/d${String(n).padStart(4, '0')}`, drop('t1'));
    w.store.seed(`${UNIT_PATH}/drops/other`, drop('t2'));
    const seen: string[] = [];
    let afterId: string | undefined;
    for (let pages = 0; pages < 10; pages += 1) {
      const q =
        afterId === undefined
          ? { termId: 't1', limit: 200 }
          : { termId: 't1', limit: 200, afterId };
      const page = await read(w, (d) => readUnitDrops(admin, UNIT_PATH, q, d));
      seen.push(...page.rows.map((r) => r.id));
      if (page.nextAfter === null) break;
      afterId = page.nextAfter;
    }
    expect(seen).toHaveLength(520);
    expect(new Set(seen).size).toBe(520);
    expect(seen).not.toContain('other');
    for (const bad of [{ termId: 5 }, { termId: 't1', limit: 0 }, { termId: 't1', limit: 201 }, {}])
      await expect(
        read(w, (d) => readUnitDrops(admin, UNIT_PATH, bad as never, d)),
      ).rejects.toThrow('not valid');
  });
});
