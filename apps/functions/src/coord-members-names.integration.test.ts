import { expect, it } from 'vitest';
import { membersList } from './coord-members';
import { ORG, UNIT_PATH, asTrial, coordWorld } from './coord-world.fakes';

const list = (w: ReturnType<typeof coordWorld>) =>
  membersList('tok', { unitPath: UNIT_PATH }, w.rt);

it('[R-API-041] members.list: no name shows ISA plus 4 characters, 6 for a clash, never an email, and a removed trial tester shows Removed tester', async () => {
  const w = coordWorld(['aaaaX1234', 'bbbbX1234', 'ccccY9999', 'ddddZ0001']);
  asTrial(w);
  for (const pid of ['aaaaX1234', 'bbbbX1234', 'ccccY9999'])
    w.store.seed(`orgs/${ORG}/people/${pid}`, { status: 'active', emailLower: `${pid}@x.test` });
  w.store.seed(`orgs/${ORG}/people/ddddZ0001`, {
    displayName: 'Gone',
    status: 'removed',
    emailLower: 'gone@x.test',
  });
  const names = Object.fromEntries((await list(w)).members.map((m) => [m.personId, m.displayName]));
  expect(names).toEqual({
    aaaaX1234: 'ISA aX1234',
    bbbbX1234: 'ISA bX1234',
    ccccY9999: 'ISA 9999',
    ddddZ0001: 'Removed tester',
  });
  for (const n of Object.values(names)) expect(n).not.toContain('@');
});
