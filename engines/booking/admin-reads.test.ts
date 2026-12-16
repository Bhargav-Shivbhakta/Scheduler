import { describe, expect, it } from 'vitest';
import { readEventAssignments, readUnitDrops } from './admin-reads';
import type { ReadDeps } from './admin-reads';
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
const read = <T>(w: World, fn: (d: ReadDeps) => Promise<T>) =>
  w.runtime.transact((s) => fn({ tx: s.tx, auditTx: s.auditTx, now: s.now, newId: s.newId }));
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

  it('[R-SEC-053] a worker, a host and another organization are refused, and nothing is logged', async () => {
    const w = makeWorld(['w1'], 1);
    for (const who of [ctxOf('w1'), ctxOf('h1', 'host'), ctxOf('a1', 'unit_admin', 'o2')])
      expect(await codeOf(read(w, (d) => readEventAssignments(who, EVENT_PATH, d)))).toBe(
        'NOT_AUTHORIZED',
      );
    expect(await codeOf(read(w, (d) => readEventAssignments(null, EVENT_PATH, d)))).toBe(
      'INVALID_INPUT',
    );
    expect(reads(w)).toHaveLength(0);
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
    expect(await read(w, (d) => readUnitDrops(admin, UNIT_PATH, d))).toEqual([]);
    expect(reads(w)).toHaveLength(0);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await releaseSlot(ctxOf('w1'), slotPath(1), w.runtime);
    const drops = await read(w, (d) => readUnitDrops(admin, UNIT_PATH, d));
    expect(drops).toHaveLength(1);
    expect(drops[0]).toMatchObject({ personId: 'w1', late: false });
    expect(JSON.stringify(reads(w)[0])).toContain('w1');
    expect(await codeOf(read(w, (d) => readUnitDrops(ctxOf('w1'), UNIT_PATH, d)))).toBe(
      'NOT_AUTHORIZED',
    );
    w.store.seed(`${UNIT_PATH}/drops/bad`, { personId: 5 });
    expect(await codeOf(read(w, (d) => readUnitDrops(admin, UNIT_PATH, d)))).toBe('RECORD_INVALID');
  });
});
