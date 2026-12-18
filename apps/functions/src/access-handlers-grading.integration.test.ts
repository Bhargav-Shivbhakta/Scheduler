import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessAddTemporary } from './access-handlers';
import { UNIT, accessWorld, audits, codeOf } from './access-test.fakes';
import type { AccessWorld } from './access-test.fakes';

vi.mock('@scheduler/engine-booking', async (original) =>
  (await import('./access-test.fakes')).releaseMock(original),
);

const ADD = {
  unitPath: UNIT,
  email: 'Temp.One@a.test',
  startsOn: '2026-01-05',
  endsOn: '2026-01-08',
  gradingMinutesPerWeek: 600,
  hrHireConfirmed: true,
};
let w: AccessWorld;
beforeEach(() => {
  w = accessWorld();
});
const add = (over = {}, token = 'tC') => accessAddTemporary(token, { ...ADD, ...over }, w.runtimes);

describe('access.addTemporary (T2-018)', () => {
  it('[R-API-037] [R-API-040] in a trial organization whatever the input, even with grading minutes, it is NOT_AUTHORIZED and the refusal is audited', async () => {
    w.rt.put('orgs/orgA', { ...(w.docs.get('orgs/orgA') as object), kind: 'trial' });
    for (const over of [{}, { gradingMinutesPerWeek: 1200 }, { gradingMinutesPerWeek: 9999 }])
      expect(await codeOf(add(over))).toBe('NOT_AUTHORIZED');
    expect(audits(w, 'access.refused')).toHaveLength(3);
    expect(audits(w, 'access.temporaryAdded')).toHaveLength(0);
  });

  it('[R-API-040] the audit entry of an add records gradingMinutesPerWeek, and 1201 is invalid-argument', async () => {
    await add({ gradingMinutesPerWeek: 900 });
    expect(audits(w, 'access.temporaryAdded')[0]).toMatchObject({
      after: { gradingMinutesPerWeek: 900 },
    });
    expect(await codeOf(add({ email: 'b@a.test', gradingMinutesPerWeek: 1201 }))).toBe(
      'INVALID_INPUT',
    );
  });
});
