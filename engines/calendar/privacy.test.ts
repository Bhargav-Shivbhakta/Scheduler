import { expect, it } from 'vitest';
import { addBusyBlock, removeBusyBlock } from './busy';
import { ORG, START, codeOf, makeWorld, run, worker } from './testing.fakes';
import { allowCalendarField } from './trail';

const ME = `orgs/${ORG}/people/pw1`;
const weekly = { kind: 'weekly', isoWeekday: 2, startMinute: 540, endMinute: 600 };
const once = { kind: 'once', startsAt: START, endsAt: START + 3_600_000 };
const stored = (w: ReturnType<typeof makeWorld>, dir: string) =>
  w.store.paths(`orgs/${ORG}/${dir}/`).map((p) => JSON.stringify(w.store.at(p)));

it('[R-PRV-029] busy audit entries and events hold only source and kind, never times or pattern', async () => {
  const w = makeWorld();
  const add = (pattern: unknown) =>
    run(w, () => addBusyBlock(worker, { personPath: ME, pattern }, w.deps));
  const a = await add(weekly);
  const b = await add(once);
  await run(w, () => removeBusyBlock(worker, { personPath: ME, id: a.id }, w.deps));
  const audit = w.store.paths(`orgs/${ORG}/audit/`).map((p) => w.store.at(p));
  expect(audit.map((e) => e?.['action']).sort()).toEqual([
    'busy.added',
    'busy.added',
    'busy.removed',
  ]);
  const entry = audit.find((e) => e?.['action'] === 'busy.removed');
  expect(entry?.['before']).toEqual({ source: 'self', kind: 'weekly' });
  expect(entry?.['target']).toBe(`${ME}/busyBlocks/${a.id}`);
  for (const text of [...stored(w, 'audit'), ...stored(w, 'domainEvents')]) {
    for (const leak of [
      'startsAt',
      'endsAt',
      'isoWeekday',
      'startMinute',
      'endMinute',
      'pattern',
      String(START),
    ])
      expect(text).not.toContain(leak);
  }
  expect(b.id).not.toBe(a.id);
});

it('[R-PRV-029] the audit allow-list refuses pattern and time fields of a busy block', () => {
  for (const f of [
    'pattern',
    'pattern.startsAt',
    'pattern.endsAt',
    'pattern.startMinute',
    'pattern.isoWeekday',
    'startMinute',
  ])
    expect(allowCalendarField(f)).toBe(false);
  expect(allowCalendarField('source')).toBe(true);
  expect(allowCalendarField('kind')).toBe(true);
});

it('[R-PRV-030] a busy block with a reason, note, description, title or label is rejected', async () => {
  const w = makeWorld();
  for (const field of ['reason', 'note', 'description', 'title', 'label']) {
    const inside = { personPath: ME, pattern: { ...weekly, [field]: 'doctor' } };
    const outside = { personPath: ME, pattern: weekly, [field]: 'doctor' };
    expect(await codeOf(run(w, () => addBusyBlock(worker, inside, w.deps)))).toBe('INVALID_INPUT');
    expect(await codeOf(run(w, () => addBusyBlock(worker, outside, w.deps)))).toBe('INVALID_INPUT');
  }
  expect(w.store.paths(`${ME}/busyBlocks/`)).toHaveLength(0);
});
