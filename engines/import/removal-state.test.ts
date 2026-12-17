import { expect, it } from 'vitest';
import { worldWithDirectory } from './flow.helpers.fakes';
import { removalStatePath } from './paths';
import {
  clearRemovalFailures,
  MAX_REMOVAL_FAILURES,
  recordRemovalFailure,
  removalsBlocked,
} from './removal-state';
import { ORG, UNIT } from './testing.fakes';

const at = { orgId: ORG, unitId: UNIT, termId: 't1' };

it('[R-IMP-023] the third failed run in a row blocks the unit, with an audit entry and an ops event', async () => {
  const w = worldWithDirectory();
  expect(MAX_REMOVAL_FAILURES).toBe(3);
  expect(await removalsBlocked(w.deps, at)).toBe(false);
  expect(await recordRemovalFailure(w.deps, at)).toBe(false);
  expect(await recordRemovalFailure(w.deps, at)).toBe(false);
  expect(await removalsBlocked(w.deps, at)).toBe(false);
  expect(await recordRemovalFailure(w.deps, at)).toBe(true);
  expect(await removalsBlocked(w.deps, at)).toBe(true);
  const actions = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => (w.db.at(p) as { action: string }).action);
  expect(actions).toContain('import.removalsBlocked');
  const events = w.db
    .under(`orgs/${ORG}/domainEvents/`)
    .map((p) => (w.db.at(p) as { type: string }).type);
  expect(events).toContain('import.removalsBlocked');
});
it('[R-IMP-023] a good run clears the count, but never a block', async () => {
  const w = worldWithDirectory();
  await recordRemovalFailure(w.deps, at);
  await clearRemovalFailures(w.deps, at);
  expect(w.db.at(removalStatePath(ORG, UNIT, 't1'))).toBeUndefined();
  await clearRemovalFailures(w.deps, at);
  for (let i = 0; i < 3; i++) await recordRemovalFailure(w.deps, at);
  await clearRemovalFailures(w.deps, at);
  expect(await removalsBlocked(w.deps, at)).toBe(true);
});
