import { describe, expect, it } from 'vitest';
import { emit, markProcessed } from './index';
import { T0, codeOf, makeHarness } from './testing.fakes';

const event = { type: 'slot.claimed', payload: { slotId: 's1' } };

async function withEvent() {
  const h = makeHarness();
  await emit(h.tx, 'orgA', event, h.deps, 'evt1');
  h.tx.commit();
  return h;
}

describe('markProcessed', () => {
  it('[R-SEC-050] writes a create-only mark and leaves the event untouched', async () => {
    const h = await withEvent();
    const before = structuredClone(h.tx.at('orgs/orgA/domainEvents/evt1'));
    await markProcessed(h.tx, 'orgA', 'notifier', 'evt1', h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/consumerMarks/notifier/events/evt1')).toEqual({
      consumer: 'notifier',
      eventId: 'evt1',
      at: T0,
    });
    expect(h.tx.at('orgs/orgA/domainEvents/evt1')).toEqual(before);
    expect(h.tx.at('orgs/orgA/domainEvents/evt1')).not.toHaveProperty('processedBy');
  });
});

describe('markProcessed: paths', () => {
  it('[R-SEC-050] consumer a with event b_c and consumer a_b with event c do not collide', async () => {
    const h = makeHarness();
    for (const id of ['b_c', 'c']) await emit(h.tx, 'orgA', event, h.deps, id);
    h.tx.commit();
    await markProcessed(h.tx, 'orgA', 'a', 'b_c', h.deps);
    await markProcessed(h.tx, 'orgA', 'a_b', 'c', h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/consumerMarks/a/events/b_c')).toMatchObject({ consumer: 'a' });
    expect(h.tx.at('orgs/orgA/consumerMarks/a_b/events/c')).toMatchObject({ consumer: 'a_b' });
  });
});

describe('markProcessed: second marks', () => {
  it('[R-SEC-050] a second mark by the same consumer fails with ALREADY_EXISTS; another consumer may mark', async () => {
    const h = await withEvent();
    await markProcessed(h.tx, 'orgA', 'notifier', 'evt1', h.deps);
    h.tx.commit();
    expect(await codeOf(markProcessed(h.tx, 'orgA', 'notifier', 'evt1', h.deps))).toBe(
      'ALREADY_EXISTS',
    );
    expect(await codeOf(markProcessed(h.tx, 'orgA', 'ledger', 'evt1', h.deps))).toBe('OK');
  });
});

describe('markProcessed: bad input', () => {
  it('[R-SEC-050] the store refuses to replace a mark', async () => {
    const h = await withEvent();
    await markProcessed(h.tx, 'orgA', 'notifier', 'evt1', h.deps);
    h.tx.commit();
    h.tx.create('orgs/orgA/consumerMarks/notifier/events/evt1', { consumer: 'other' });
    expect(() => h.tx.commit()).toThrow('ALREADY_EXISTS');
  });

  it.each([
    ['bad organization', ['a/b', 'notifier', 'evt1']],
    ['bad consumer', ['orgA', 'no/tifier', 'evt1']],
    ['bad event ID', ['orgA', 'notifier', '../x']],
    ['an event that does not exist', ['orgA', 'notifier', 'ghost']],
  ])('refuses %s and writes nothing', async (_name, [org, consumer, id]) => {
    const h = await withEvent();
    const run = markProcessed(h.tx, org as string, consumer as string, id as string, h.deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
    h.tx.commit();
    expect([...h.tx.docs.keys()]).toEqual(['orgs/orgA/domainEvents/evt1']);
  });

  it('refuses a missing or broken clock', async () => {
    const h = await withEvent();
    const bad = { now: () => new Date('nope') };
    expect(await codeOf(markProcessed(h.tx, 'orgA', 'n', 'evt1', bad))).toBe('INVALID_INPUT');
  });
});
