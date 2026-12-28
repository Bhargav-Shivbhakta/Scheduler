import { expect, it } from 'vitest';
import { mySummary, unwrapRead } from './index';
import { COPY, NOW, UNIT_PATH, codeOf, ctxOf, fakeSource, makeWorld } from './testing.fakes';
import { IN, facts } from './testing.summary';

const own = (ctx = ctxOf('w1', 'worker'), input: unknown = IN) => {
  const w = makeWorld();
  const source = fakeSource({
    [UNIT_PATH]: facts().map((f, i) => (i === 0 ? { ...f, contestRef: 'ref1' } : f)),
  });
  return { w, source, out: w.run((s) => mySummary(ctx, input, s, { source, copy: COPY })) };
};

it('[R-RPT-011] a worker reads only their own rows, with the way to ask for a correction', async () => {
  const { out, source, w } = own();
  const s = unwrapRead(await out);
  expect(s.people.map((p) => p.personId)).toEqual(['w1']);
  expect(s.people[0]?.rows[0]?.contestRef).toBe('ref1');
  expect(s.people[0]?.rows[1]).not.toHaveProperty('contestRef');
  expect(source.calls[0]?.who).toBe('own');
  expect(JSON.stringify(s)).not.toMatch(/Blake|w2/);
  expect(w.audit()[0]).toMatchObject({
    recipientKind: 'self',
    basis: 'own_record',
    purpose: 'inspection',
    subjectIds: ['w1'],
  });
});

it('[R-RPT-011] has no way to name another person, and refuses a host or a worker of another unit', async () => {
  expect(await codeOf(own(ctxOf('w1', 'worker'), { ...IN, personId: 'w2' }).out)).toBe(
    'INVALID_INPUT',
  );
  for (const ctx of [ctxOf('h1', 'host'), ctxOf('w1', 'worker', 'u2')]) {
    const { out, source } = own(ctx);
    const r = await out;
    expect(r.ok).toBe(false);
    expect(source.calls).toEqual([]);
  }
  const w2 = unwrapRead(await own(ctxOf('w2', 'worker')).out);
  expect(w2.people.map((p) => p.personId)).toEqual(['w2']);
});

void NOW;
