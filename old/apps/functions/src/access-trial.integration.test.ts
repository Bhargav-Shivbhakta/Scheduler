import { beforeEach, expect, it, vi } from 'vitest';
import { accessAddTemporary, accessExtend, accessReopen } from './access-handlers';
import { UNIT, accessWorld, codeOf, type AccessWorld } from './access-test.fakes';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

let w: AccessWorld;
beforeEach(() => {
  w = accessWorld();
  w.rt.put('orgs/orgA', { ...(w.docs.get('orgs/orgA') as object), kind: 'trial' });
});

it('[R-PRV-032] in a trial org access add, extend and reopen are all refused', async () => {
  const add = { unitPath: UNIT, email: 'a@a.test', startsOn: '2026-01-05', endsOn: '2026-01-08' };
  const body = { unitPath: UNIT, personId: 'workerA', newEndsOn: '2026-05-21', reason: 'x' };
  for (const call of [
    accessAddTemporary('tC', add, w.runtimes),
    accessExtend('tC', body, w.runtimes),
    accessReopen('tC', body, w.runtimes),
  ])
    expect(await codeOf(call)).toBe('NOT_AUTHORIZED');
});
