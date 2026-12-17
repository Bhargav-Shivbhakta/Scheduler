import { expect, it } from 'vitest';
import { EVENT_PATH } from '../testing.fakes';
import { ask, doc, moveEvent, overWorld } from './testing.fakes';

it('[R-HRS-063] a request the system voided (the event moved) does not use up the one request', async () => {
  const w = overWorld();
  const r = await ask(w);
  await moveEvent(w, 0, 60);
  expect(w.store.at(`${EVENT_PATH}/requesters/w1`)).toBeUndefined();
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'voided', endReason: 'event_moved' });
});

it('[R-HRS-063] the one-request marker is kept under the hours retention and names its person', async () => {
  const w = overWorld();
  await ask(w);
  expect(w.store.at(`${EVENT_PATH}/requesters/w1`)).toMatchObject({
    categories: ['hours'],
    subjectIds: ['w1'],
  });
});
