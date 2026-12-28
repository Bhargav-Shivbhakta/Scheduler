import { describe, expect, it } from 'vitest';
import {
  accessState,
  effectiveRoles,
  inRecordsWindow,
  isRecordsOnly,
  parseWorkerAccess,
} from './access-window';
import { planAccessMigration } from './access-migrate';
import { OPEN_WINDOW } from './testing.fakes';
import type { MembershipDoc } from './types';

const stamp = { orgId: 'o', personId: 'p', createdAt: '', updatedAt: '', updatedBy: 's' };
const ends = Date.parse(OPEN_WINDOW.endsAt);
const worker = (extra: Partial<MembershipDoc> = {}): MembershipDoc => ({
  ...stamp,
  roles: ['worker'],
  active: true,
  workerAccess: OPEN_WINDOW,
  ...extra,
});

describe('worker access window (1/2)', () => {
  it.each([
    ['missing', undefined],
    ['not an object', 'x'],
    ['end not after start', { ...OPEN_WINDOW, endsAt: OPEN_WINDOW.startsAt }],
    ['bad instant', { ...OPEN_WINDOW, startsAt: '2026-01-01' }],
    ['unknown kind', { ...OPEN_WINDOW, kind: 'forever' }],
    ['unknown setter', { ...OPEN_WINDOW, setBy: 'robot' }],
    ['terms not a list', { ...OPEN_WINDOW, termIds: 't1' }],
    ['bad term id', { ...OPEN_WINDOW, termIds: ['a/b'] }],
    ['marker missing', { ...OPEN_WINDOW, noticeSentFor: undefined }],
  ])('[R-ACC-030] parseWorkerAccess rejects a window that is %s with RECORD_INVALID', (_n, raw) => {
    expect(() => parseWorkerAccess(raw)).toThrowError(
      expect.objectContaining({ code: 'RECORD_INVALID' }),
    );
  });

  it('[R-ACC-030] reads a good window back unchanged', () => {
    expect(parseWorkerAccess(OPEN_WINDOW)).toEqual(OPEN_WINDOW);
  });

  it('[R-ACC-034] worker is open at endsAt - 1 ms and absent at endsAt, before any job runs', () => {
    expect(effectiveRoles(worker(), ends - 1)).toEqual(['worker']);
    expect(effectiveRoles(worker(), ends)).toEqual([]);
    expect(accessState(OPEN_WINDOW, ends)).toBe('ended');
  });

  it('[R-ACC-034] worker is absent before startsAt and present at startsAt', () => {
    const start = Date.parse(OPEN_WINDOW.startsAt);
    expect(effectiveRoles(worker(), start - 1)).toEqual([]);
    expect(effectiveRoles(worker(), start)).toEqual(['worker']);
  });

  it('[R-ACC-034] a worker role without a readable window never counts, and other roles stay', () => {
    expect(effectiveRoles(worker({ workerAccess: undefined }), ends - 1)).toEqual([]);
    const both = worker({ roles: ['worker', 'host'] });
    expect(effectiveRoles(both, ends)).toEqual(['host']);
    expect(effectiveRoles(worker({ active: false }), ends - 1)).toEqual([]);
  });
});

describe('worker access window (2/2)', () => {
  it('[R-ACC-038] the records window lasts 30 days after the end, exclusive at day 30', () => {
    const day = 86_400_000;
    expect(inRecordsWindow(worker(), ends - 1)).toBe(false);
    expect(inRecordsWindow(worker(), ends + 29 * day)).toBe(true);
    expect(inRecordsWindow(worker(), ends + 30 * day)).toBe(false);
  });

  it('[R-ACC-038] a person with another open membership is not records-only', () => {
    const host = { unitId: 'u2', data: worker({ roles: ['host'], workerAccess: undefined }) };
    const ended = { unitId: 'u1', data: worker({ active: false, endReason: 'access_ended' }) };
    expect(isRecordsOnly([ended], ends + 1)).toBe(true);
    expect(isRecordsOnly([ended, host], ends + 1)).toBe(false);
    // closed by a roster removal, not by the access end: no records-only view
    expect(isRecordsOnly([{ unitId: 'u1', data: worker({ active: false }) }], ends + 1)).toBe(
      false,
    );
  });
});

describe('migration of existing worker memberships', () => {
  const row = (over = {}) => ({
    membershipPath: 'orgs/o/units/u/memberships/p1',
    hasWindow: false,
    createdAt: '2026-01-05T10:00:00.000Z',
    latestTerm: { termId: 't1', endsOn: '2026-05-21' },
    ...over,
  });
  it('[R-ACC-030] fills the window from the latest roster term and lists rows it cannot fill', () => {
    const plan = planAccessMigration(
      [
        row(),
        row({ membershipPath: 'x', latestTerm: null }),
        row({ membershipPath: 'y', hasWindow: true }),
      ],
      'America/Los_Angeles',
    );
    expect(plan.refused).toEqual(['x']);
    expect(plan.fills).toHaveLength(1);
    expect(plan.fills[0]?.workerAccess).toMatchObject({
      endsAt: '2026-05-22T07:00:00.000Z',
      kind: 'term',
      termIds: ['t1'],
      setBy: 'import',
    });
  });
});
