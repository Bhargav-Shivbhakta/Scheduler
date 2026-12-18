import type { Ctx } from '@scheduler/engine-identity';
import { expect, it } from 'vitest';
import { createShiftSource } from './attendance-summary-source';
import {
  ORG,
  EVENT,
  RANGE,
  START,
  UNIT,
  admin,
  checkin,
  iso,
  lister,
  world,
} from './attendance-summary-test.fakes';

it('[R-CHK-039] a walk-in whose request was declined or expired sees "Walk-in not approved" with no minutes in their own summary', async () => {
  const w = world();
  const sub = (status: string) => ({
    eventId: 'e1',
    slotPath: `${EVENT}/slots/s1`,
    unitId: 'u1',
    absentPersonId: 'w1',
    walkInPersonId: 'w9',
    requestedBy: 'h1',
    idCheckAttested: true,
    status,
    requestedAt: iso(START),
    expiresAt: iso(START + 86_400_000),
    decidedAt: null,
    decidedBy: null,
    reasonCode: null,
    originalAbsent: null,
    updatedAt: iso(START),
    updatedBy: 'system',
  });
  w.docs.set(`${UNIT}/substitutions/e1_s1`, sub('declined'));
  w.docs.set(`${UNIT}/substitutions/e1_s2`, sub('pending'));
  const me: Ctx = { orgId: ORG, pid: 'w9', oa: false, units: { u1: ['worker'] } };
  const page = await createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100);
  expect(page.facts).toHaveLength(1);
  expect(page.facts[0]).toMatchObject({
    personId: 'w9',
    status: 'walk_in_not_approved',
    creditMinutes: 0,
    method: null,
  });
  expect(JSON.stringify(page.facts)).not.toMatch(/w1|h1/);
});

it('[R-CHK-044] a coordinator confirming a not-run exam is shown as a confirmation, by the admin role', async () => {
  const w = world();
  w.docs.set(
    `${UNIT}/checkins/e1_w1`,
    checkin('w1', { method: 'admin_confirm', confirmedBy: 'a1', hostConfirmedAt: null }),
  );
  const page = await createShiftSource(lister).unitShifts(admin, UNIT, RANGE, w.scope, 100);
  expect(page.facts.find((f) => f.personId === 'w1')).toMatchObject({
    method: 'admin_confirm',
    confirmedByRole: 'admin',
    status: 'present',
  });
});

it('[R-CHK-049] a person an approved walk-in covered is not offered a correction request', async () => {
  const w = world();
  w.docs.set(
    `${UNIT}/checkins/e1_w1`,
    checkin('w1', { status: 'no_check_in', method: null, at: null, substitutedBy: true }),
  );
  const me: Ctx = { orgId: ORG, pid: 'w1', oa: false, units: { u1: ['worker'] } };
  const page = await createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100);
  expect(page.facts[0]).toMatchObject({ status: 'missing', contestRef: null });
});
