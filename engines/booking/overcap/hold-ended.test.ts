import { expect, it } from 'vitest';
import { matchesCatalog } from '../../audit';
import { ctxOf, DAY, NOW, slotPath, trailDocs, UNIT_PATH } from '../testing.fakes';
import { holdEndedEvent } from './hold-ended';
import { sweepOverCapRequests } from './sweep';
import { withdrawOverCap } from './withdraw';
import { ask, overWorld } from './testing.fakes';

const ended = (w: ReturnType<typeof overWorld>) =>
  trailDocs(w.store).events.filter((e) => e['type'] === 'slot.holdEnded');

it('[R-HRS-029] the builder makes the catalog shape: the slot path, state open and a fixed reason', () => {
  const event = holdEndedEvent(slotPath(1), 'expired');
  expect(event).toEqual({
    type: 'slot.holdEnded',
    payload: { path: slotPath(1), state: 'open', reason: 'expired' },
  });
  expect(matchesCatalog(event.type, event.payload)).toBe(true);
});

it('[R-HRS-029] a withdrawn and an expired request each emit exactly the builder\u2019s event, with the end reason, and no slot.reopened', async () => {
  const w = overWorld();
  const r = await ask(w);
  await withdrawOverCap(ctxOf('w1'), r.requestPath, w.runtime);
  expect(ended(w).map((e) => e['payload'])).toEqual([
    holdEndedEvent(r.slotPath, 'withdrawn').payload,
  ]);
  const x = overWorld();
  const q = await ask(x);
  x.clock = NOW + DAY;
  await sweepOverCapRequests(UNIT_PATH, x.runtime);
  expect(ended(x).map((e) => e['payload'])).toEqual([
    holdEndedEvent(q.slotPath, 'expired').payload,
  ]);
  expect(trailDocs(x.store).events.map((e) => e['type'])).not.toContain('slot.reopened');
});
