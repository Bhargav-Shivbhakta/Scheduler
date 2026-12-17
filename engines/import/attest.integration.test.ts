import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { ATTESTATION_TEXT, needsAdditionConfirmation } from './commit-additions';
import {
  acceptAll,
  commitRoster,
  person,
  startRoster,
  startSchedule,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { ORG, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};
const mails = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => `p${from + i}@campus.test`);
const rows = (list: string[]) => list.flatMap((e) => person(e, e));
const commit = (w: World, importId: string, extra: Record<string, unknown>) =>
  commitImport(w.admin, { unitPath: UNIT_PATH, importId, ...extra }, w.deps);
const actions = (w: World) =>
  w.db.under(`orgs/${ORG}/audit/`).map((p) => (w.db.at(p) as { action: string }).action);

async function ready(w: World, list: string[]) {
  const r = await startRoster(w, rows(list));
  await acceptAll(w, r.importId);
  return r.importId;
}

it('[R-IMP-026] a roster commit needs the admin to attest the file lists hired student employees', async () => {
  const w = worldWithDirectory();
  const id = await ready(w, mails(2));
  expect(ATTESTATION_TEXT).toContain('student employees (ISAs) hired by HR');
  expect(await code(commit(w, id, {}))).toBe('ATTESTATION_REQUIRED');
  expect(await code(commit(w, id, { attestStudentEmployees: 'yes' }))).toBe('ATTESTATION_REQUIRED');
  expect(w.db.under(`${UNIT_PATH}/memberships`)).toEqual([]);
  expect((w.db.at<JobDoc>(`${UNIT_PATH}/imports/${id}`) as JobDoc).status).toBe('review');
});
it('[R-IMP-026] the attestation is audited, and a small add needs no typed count after the first import', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  await commitRoster(w, await ready(w, mails(10)));
  const id = await ready(w, mails(14));
  await commit(w, id, { attestStudentEmployees: true });
  expect(actions(w).filter((a) => a === 'import.attested')).toHaveLength(2);
  expect(actions(w).filter((a) => a === 'import.additionsConfirmed')).toHaveLength(1);
});
it('[R-IMP-026] more than 25 additions needs the typed number, audited', async () => {
  const w = worldWithDirectory();
  const id = await ready(w, mails(26));
  expect(await code(commit(w, id, { attestStudentEmployees: true }))).toBe(
    'ADDITIONS_NOT_CONFIRMED',
  );
  expect(await code(commit(w, id, { attestStudentEmployees: true, confirmAdditions: 25 }))).toBe(
    'ADDITIONS_NOT_CONFIRMED',
  );
  await commit(w, id, { attestStudentEmployees: true, confirmAdditions: 26 });
  expect(actions(w)).toContain('import.additionsConfirmed');
});
it('[R-IMP-026] more than half the current roster as additions needs the typed number', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  await commitRoster(w, await ready(w, mails(10)));
  const five = await ready(w, mails(15));
  expect(await code(commit(w, five, { attestStudentEmployees: true }))).toBe('none');
  const six = await ready(w, mails(24));
  expect(await code(commit(w, six, { attestStudentEmployees: true }))).toBe(
    'ADDITIONS_NOT_CONFIRMED',
  );
});
it('[R-IMP-026] a schedule commit needs neither', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  await acceptAll(w, r.importId);
  expect(await code(commit(w, r.importId, {}))).toBe('none');
  expect(actions(w)).not.toContain('import.attested');
});
it('[R-IMP-026] an older job with no addition count reads as zero', () => {
  expect(needsAdditionConfirmation({ previousRoster: 10 } as JobDoc)).toBe(false);
});
it('[R-IMP-026] a job saved without an addition count is treated as adding nobody', () => {
  expect(needsAdditionConfirmation({ additions: undefined } as never)).toBe(false);
});
