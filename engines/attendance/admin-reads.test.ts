import { describe, expect, it } from 'vitest';
import { readEventCheckins, unwrapRead } from './admin-reads';
import { hostConfirm } from './host-confirm';
import { EVENT_PATH, auditDocs, codeOf, ctxOf, makeWorld } from './testing.fakes';
import type { World } from './testing.fakes';

const read = (w: World, who: unknown = ctxOf('a1', 'unit_admin')) =>
  w.runtime.transact((s) => readEventCheckins(who, EVENT_PATH, s));

describe('readEventCheckins', () => {
  it("[R-CHK-018] a unit admin reads an event's check-ins only through this call, which logs a disclosure naming each person", async () => {
    const w = makeWorld();
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1', 'w2'], 'other', w.deps);
    const rows = unwrapRead(await read(w));
    expect(rows.map((r) => [r.personId, r.status, r.method, r.confirmedBy]).sort()).toEqual([
      ['w1', 'present', 'host', 'h1'],
      ['w2', 'present', 'host', 'h1'],
    ]);
    expect(Object.keys(rows[0] ?? {})).not.toContain('hostIds');
    const logged = auditDocs(w.store).filter((a) => a['action'] === 'read');
    expect(logged).toMatchObject([
      {
        actorId: 'a1',
        recipientKind: 'school_official',
        basis: 'legitimate_educational_interest',
        purpose: 'review',
        categories: ['attendance'],
      },
    ]);
    expect((logged[0]?.['subjectIds'] as string[]).sort()).toEqual(['w1', 'w2']);
  });

  it('reads only the event asked for, and logs nothing when nothing is returned', async () => {
    const w = makeWorld();
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
    const other = await w.runtime.transact((s) =>
      readEventCheckins(ctxOf('a1', 'unit_admin'), EVENT_PATH.replace('e1', 'e2'), s),
    );
    expect(unwrapRead(other)).toEqual([]);
    expect(auditDocs(w.store).filter((a) => a['action'] === 'read')).toEqual([]);
  });
});

describe('readEventCheckins (2)', () => {
  it('[R-CHK-018] a refused read (worker, host, other unit or organization) is logged as read.denied and returned', async () => {
    const w = makeWorld();
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
    for (const who of [
      ctxOf('w1', 'worker'),
      ctxOf('h1', 'host'),
      ctxOf('a1', 'unit_admin', 'o1', 'u2'),
    ]) {
      const r = await read(w, who);
      expect(r.ok).toBe(false);
      expect(await codeOf(Promise.resolve().then(() => unwrapRead(r)))).toBe('NOT_AUTHORIZED');
    }
    const denied = auditDocs(w.store).filter((a) => a['action'] === 'read.denied');
    expect(denied).toHaveLength(3);
    expect(denied[0]).toMatchObject({ target: EVENT_PATH, categories: ['attendance'] });
    const foreign = await read(w, ctxOf('a1', 'unit_admin', 'o2'));
    expect(foreign.ok).toBe(false);
    expect(auditDocs(w.store).at(-1)).toMatchObject({ action: 'read.denied' });
  });

  it('refuses a bad context or path', async () => {
    const w = makeWorld();
    expect(await codeOf(read(w, 'x'))).toBe('INVALID_INPUT');
    expect(
      await codeOf(
        w.runtime.transact((s) => readEventCheckins(ctxOf('a1', 'unit_admin'), 'orgs/o1', s)),
      ),
    ).toBe('INVALID_INPUT');
  });
});
