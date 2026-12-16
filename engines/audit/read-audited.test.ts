import { describe, expect, it } from 'vitest';
import { withAuditedRead } from './index';
import { codeOf, disclosureOf, makeHarness, unitAdmin } from './testing.fakes';

const target = 'orgs/orgA/units/u1/events/e1/private/assignment';

describe('withAuditedRead', () => {
  it('returns the read result and logs the read in the same transaction', async () => {
    const h = makeHarness();
    const read = () => Promise.resolve({ score: 4 });
    const result = await withAuditedRead(h.tx, unitAdmin, target, disclosureOf(), read, h.deps);
    h.tx.commit();
    expect(result).toEqual({ score: 4 });
    expect(h.tx.docs.size).toBe(1);
    expect(h.tx.at('orgs/orgA/audit/id001')?.action).toBe('read');
  });

  it('[R-PRV-025] can name the subjects actually returned, computed from the result', async () => {
    const h = makeHarness();
    const read = () => Promise.resolve({ people: ['pw7', 'pw8'] });
    const disclosure = (r: { people: string[] }) => disclosureOf({ subjectIds: r.people });
    await withAuditedRead(h.tx, unitAdmin, target, disclosure, read, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.subjectIds).toEqual(['pw7', 'pw8']);
  });
});

describe('withAuditedRead: fail closed', () => {
  it('when the log cannot be written the read result is not returned', async () => {
    const h = makeHarness();
    let got: unknown;
    const read = () => Promise.resolve((got = 'secret result'));
    const bad = disclosureOf({ purpose: 'free text' });
    const run = withAuditedRead(h.tx, unitAdmin, target, bad, read, h.deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
    expect(got).toBe('secret result');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('logs nothing when the read itself fails', async () => {
    const h = makeHarness();
    const read = () => Promise.reject(new Error('down'));
    const run = withAuditedRead(h.tx, unitAdmin, target, disclosureOf(), read, h.deps);
    await expect(run).rejects.toThrow('down');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});
