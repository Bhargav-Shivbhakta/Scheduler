import { expect, it } from 'vitest';
import { offeringsWithoutEvents, coverage, forecast, unwrapRead } from './index';
import { COPY, UNIT_PATH, admin, codeOf } from './testing.fakes';
import { RANGE, WEEK, setup } from './testing.reports.seed';

it('[R-EXM-023] coverage lists each live event with its required, filled and open slots', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(
    await w.run((s) => coverage(admin(), { unitPath: UNIT_PATH, ...RANGE }, s, deps)),
  );
  expect(page.notice).toBe(COPY.notice);
  expect(page.rows.map((r) => [r.eventId, r.requiredSlots, r.filledSlots, r.openSlots])).toEqual([
    ['e1', 2, 1, 1],
    ['e2', 1, 0, 1],
  ]);
  expect(w.audit()[0]).toMatchObject({ action: 'report.read', after: { kind: 'coverage' } });
  expect(w.audit()[0]?.['subjectIds']).toBeUndefined();
});

it('pages coverage with a limit and a cursor', async () => {
  const { w, deps } = setup();
  const first = unwrapRead(
    await w.run((s) => coverage(admin(), { unitPath: UNIT_PATH, ...RANGE, limit: 1 }, s, deps)),
  );
  expect(first.rows).toHaveLength(1);
  expect(first.next).toBe('e1');
  const second = unwrapRead(
    await w.run((s) =>
      coverage(admin(), { unitPath: UNIT_PATH, ...RANGE, limit: 1, afterId: 'e1' }, s, deps),
    ),
  );
  expect(second.rows.map((r) => r.eventId)).toEqual(['e2']);
  expect(second.next).toBe('e2');
});

it('[R-EXM-024] forecast totals slots and minutes per ledger week against default capacity', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(
    await w.run((s) => forecast(admin(), { unitPath: UNIT_PATH, ...RANGE }, s, deps)),
  );
  expect(page.rows).toEqual([
    {
      weekKey: WEEK,
      events: 2,
      slots: 3,
      slotMinutes: 450,
      capacityMinutes: 1200,
      shortfallMinutes: 0,
    },
  ]);
});

it('[R-EXM-023] lists the offerings of a term with no event and not marked as having none', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(
    await w.run((s) =>
      offeringsWithoutEvents(admin(), { unitPath: UNIT_PATH, termId: 't1' }, s, {
        ...deps,
        skipField: 'skip',
      }),
    ),
  );
  expect(page.rows).toEqual([{ offeringId: 'off2', subject: 'CS', catalog: '210', section: '01' }]);
  expect(
    await codeOf(
      w.run((s) =>
        offeringsWithoutEvents(admin(), { unitPath: UNIT_PATH }, s, { ...deps, skipField: 'skip' }),
      ),
    ),
  ).toBe('RECORD_INVALID');
});
