import { expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import { releaseAllForPerson } from './remove-person';
import { ctxOf, makeWorld, personOf, slotPath, trailDocs, UNIT_PATH } from './testing.fakes';

const w1 = ctxOf('w1');
const payloadsOf = (store: Parameters<typeof trailDocs>[0], type: string) =>
  trailDocs(store)
    .events.filter((e) => e['type'] === type)
    .map((e) => e['payload']);

it('[R-NOT-032] a drop emits slot.released with exactly the catalog fields', async () => {
  const w = makeWorld(['w1'], 1);
  await claimSlot(w1, slotPath(1), w.runtime);
  await releaseSlot(w1, slotPath(1), w.runtime);
  const out = payloadsOf(w.store, 'slot.released');
  expect(out).toHaveLength(1);
  expect(out.every((p) => matchesCatalog('slot.released', p))).toBe(true);
});

it('[R-NOT-032] a roster release emits slot.unassigned with exactly the catalog fields', async () => {
  const w = makeWorld(['w1'], 1);
  await claimSlot(w1, slotPath(1), w.runtime);
  await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime);
  const out = payloadsOf(w.store, 'slot.unassigned');
  expect(out).toHaveLength(1);
  expect(out.every((p) => matchesCatalog('slot.unassigned', p))).toBe(true);
});
