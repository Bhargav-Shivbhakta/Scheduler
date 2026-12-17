import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditEntry, DomainEvent } from '@scheduler/engine-identity';
import { matchesCatalog } from '@scheduler/engine-audit';
import { toAuditEntry, writeTrail } from './audit-trail';
import {
  adminsAppoint,
  orgAdminsGrant,
  orgsActivate,
  unitsCreate,
  type Runtime,
} from './identity-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';

let rt: MemoryRuntime;
beforeEach(() => {
  rt = new MemoryRuntime();
  seedRuntime(rt);
});

const keysOf = (part: string) => [...rt.docs.keys()].filter((k) => k.includes(`/${part}/`));
const docOf = (path: string) => rt.docs.get(path) as Record<string, unknown>;
const AT = '2026-01-05T10:00:00.000Z';

async function failure(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

describe('identity handlers write through the audit engine', () => {
  it('[R-SEC-049] unit.create leaves an engine-built entry: server clock, category, no caller time', async () => {
    await unitsCreate('tA', { name: 'Physics' }, rt);
    const [path] = keysOf('audit');
    expect(docOf(path as string)).toEqual({
      actorId: 'adminA',
      action: 'unit.create',
      target: expect.stringMatching(/^orgs\/orgA\/units\//),
      unitId: expect.any(String),
      after: { name: 'Physics' },
      categories: ['organization'],
      at: AT,
    });
  });
});

describe('identity handlers: people and events', () => {
  it('[R-SEC-049] an appointment writes an entry naming the person and an immutable event', async () => {
    const input = { unitPath: 'orgs/orgA/units/u1', personId: 'workerA' };
    await adminsAppoint('tA', input, rt);
    const [entry] = keysOf('audit').map((p) => docOf(p));
    expect(entry).toMatchObject({
      action: 'admin.appoint',
      subjectIds: ['workerA'],
      categories: ['identity'],
      unitId: 'u1',
    });
    const [event] = keysOf('domainEvents').map((p) => docOf(p));
    expect(event).toMatchObject({ type: 'membership.changed', at: AT });
    expect(event).not.toHaveProperty('processedBy');
    expect(matchesCatalog('membership.changed', event?.['payload'])).toBe(true);
  });
});

describe('identity handlers: platform owner', () => {
  it('[R-SEC-049] organization activation and admin grants are written by the platform owner', async () => {
    const act = { orgId: 'orgC', agreementSignedAt: '2026-01-02', hecvatRef: 'HECVAT-1' };
    await orgsActivate('tOwner', act, rt);
    const grant = { orgId: 'orgA', personId: 'workerA' };
    await orgAdminsGrant('tOwner', grant, rt);
    const activation = docOf(keysOf('audit').find((k) => k.startsWith('orgs/orgC/')) as string);
    expect(activation).toMatchObject({ action: 'org.activate', target: 'orgs/orgC', unitId: null });
    expect(activation.categories).toEqual(['organization']);
    const granted = docOf(keysOf('audit').find((k) => k.startsWith('orgs/orgA/')) as string);
    expect(granted).toMatchObject({ action: 'orgAdmin.grant', actorId: 'owner' });
  });

  it('[R-SEC-049] nothing in the handlers writes the audit collections with set()', async () => {
    const real = rt.transact.bind(rt);
    const sets: string[] = [];
    const spy: Runtime = {
      transact: (fn) =>
        real((deps) => {
          const set = deps.tx.set.bind(deps.tx);
          return fn({ ...deps, tx: { ...deps.tx, set: (p, d) => (sets.push(p), set(p, d)) } });
        }),
    };
    await unitsCreate('tA', { name: 'X' }, spy);
    await adminsAppoint('tA', { unitPath: 'orgs/orgA/units/u1', personId: 'workerA' }, spy);
    expect(keysOf('audit')).toHaveLength(2);
    expect(sets.filter((p) => /\/(audit|domainEvents)\//.test(p))).toEqual([]);
  });
});

describe('the in-memory transaction matches the real adapter', () => {
  it('refuses two creates of the same path in one transaction', async () => {
    const twice = rt.transact(async (deps) => {
      deps.auditTx.create('orgs/orgA/audit/dup', { a: 1 });
      deps.auditTx.create('orgs/orgA/audit/dup', { a: 2 });
    });
    expect(await failure(twice)).toBe('UNTYPED');
    expect(rt.docs.has('orgs/orgA/audit/dup')).toBe(false);
  });

  it('[R-SEC-049] refuses set() on audit paths, including a leading slash', async () => {
    const run = (p: string) => rt.transact(async (deps) => deps.tx.set(p, { a: 1 }));
    expect(await failure(run('orgs/orgA/audit/x'))).toBe('UNTYPED');
    expect(await failure(run('orgs/orgA/consumerMarks/c/events/e'))).toBe('UNTYPED');
  });
});

describe('retries never overwrite', () => {
  it('[R-SEC-049] [R-SEC-046] a callable retried with the same IDs fails and changes nothing', async () => {
    await unitsCreate('tA', { name: 'Physics' }, rt);
    const before = structuredClone([...rt.docs]);
    rt.resetIds();
    expect(await failure(unitsCreate('tA', { name: 'Changed' }, rt))).toBe('UNTYPED');
    expect([...rt.docs]).toEqual(before);
  });

  it('[R-SEC-049] [R-SEC-046] the same event ID written twice fails with ALREADY_EXISTS', async () => {
    const event: DomainEvent = {
      id: 'evt1',
      type: 'person.added',
      payload: { personId: 'p1' },
      at: AT,
    };
    const run = () =>
      rt.transact((deps) => writeTrail(deps, 'orgA', { audit: [], events: [event] }));
    await run();
    const stored = structuredClone(docOf('orgs/orgA/domainEvents/evt1'));
    expect(await failure(run())).toBe('ALREADY_EXISTS');
    expect(docOf('orgs/orgA/domainEvents/evt1')).toEqual(stored);
  });
});

describe('what the mapping refuses', () => {
  const entry = (extra: Partial<AuditEntry> = {}): AuditEntry => ({
    actorId: 'adminA',
    action: 'unit.create',
    target: 'orgs/orgA/units/u1',
    before: null,
    after: { name: 'X' },
    at: AT,
    ...extra,
  });
  const write = (e: AuditEntry) =>
    rt.transact((deps) => writeTrail(deps, 'orgA', { audit: [e], events: [] }));

  it('[R-SEC-049] drops null values and the caller time when mapping', () => {
    const mapped = toAuditEntry(entry());
    expect(mapped).not.toHaveProperty('before');
    expect(mapped).not.toHaveProperty('at');
  });

  it('[R-SEC-049] a field outside the identity allow-list stops the write', async () => {
    expect(await failure(write(entry({ after: { name: 'X', note: 'free text' } })))).toBe(
      'INVALID_INPUT',
    );
    expect(await failure(write(entry({ after: { accessToken: 'x' } })))).toBe('INVALID_INPUT');
    expect(keysOf('audit')).toEqual([]);
  });
});
