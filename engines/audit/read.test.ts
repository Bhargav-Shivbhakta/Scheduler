import { describe, expect, it } from 'vitest';
import { recordRead, withAuditedRead } from './index';
import { T0, codeOf, makeHarness, unitAdmin } from './testing.fakes';

const target = 'orgs/orgA/units/u1/events/e1/private/assignment';

describe('recordRead', () => {
  it('writes a read entry: reader as actor, the record as target, the purpose as reason', async () => {
    const h = makeHarness();
    const id = await recordRead(h.tx, unitAdmin, target, 'hours export', h.deps);
    h.tx.commit();
    expect(h.tx.at(`orgs/orgA/audit/${id}`)).toEqual({
      actorId: 'pu1',
      action: 'read',
      target,
      unitId: 'u1',
      at: T0,
      reason: 'hours export',
    });
  });

  it('refuses a target outside the caller organization and records nothing', async () => {
    const h = makeHarness();
    const other = 'orgs/orgB/units/u1/events/e1';
    expect(await codeOf(recordRead(h.tx, unitAdmin, other, 'x', h.deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it.each([
    ['no purpose', unitAdmin, target, '', {}],
    ['purpose not a string', unitAdmin, target, 5, {}],
    ['no caller', null, target, 'x', {}],
    ['bad caller organization', { ...unitAdmin, orgId: 'a/b' }, target, 'x', {}],
    ['bad caller person', { ...unitAdmin, pid: '' }, target, 'x', {}],
    ['no clock', unitAdmin, target, 'x', { now: undefined }],
    ['clock not a date', unitAdmin, target, 'x', { now: () => 'now' }],
    ['clock invalid', unitAdmin, target, 'x', { now: () => new Date('nope') }],
  ])('rejects %s', async (_name, ctx, tgt, purpose, over) => {
    const h = makeHarness();
    const deps = { ...h.deps, ...over } as typeof h.deps;
    const run = recordRead(h.tx, ctx as never, tgt, purpose as string, deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
  });
});

describe('withAuditedRead', () => {
  it('returns the read result and logs the read in the same transaction', async () => {
    const h = makeHarness();
    const result = await withAuditedRead(
      h.tx,
      unitAdmin,
      target,
      'score review',
      () => Promise.resolve({ score: 4 }),
      h.deps,
    );
    h.tx.commit();
    expect(result).toEqual({ score: 4 });
    expect(h.tx.docs.size).toBe(1);
    expect(h.tx.at('orgs/orgA/audit/id001')?.action).toBe('read');
  });
});

describe('withAuditedRead: fail closed', () => {
  it('when the log cannot be written the read result is not returned', async () => {
    const h = makeHarness();
    let got: unknown;
    const run = withAuditedRead(
      h.tx,
      unitAdmin,
      target,
      '',
      () => Promise.resolve((got = 'secret result')),
      h.deps,
    );
    expect(await codeOf(run)).toBe('INVALID_INPUT');
    expect(got).toBe('secret result');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('logs nothing when the read itself fails', async () => {
    const h = makeHarness();
    const run = withAuditedRead(
      h.tx,
      unitAdmin,
      target,
      'x',
      () => Promise.reject(new Error('down')),
      h.deps,
    );
    await expect(run).rejects.toThrow('down');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});
