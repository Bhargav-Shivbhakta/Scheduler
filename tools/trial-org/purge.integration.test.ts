import { expect, it } from 'vitest';
import { CONFIRM_TEXT, STAGING_PROJECT, type TrialToolEnv } from './guards';
import { PAGE, PurgeRefused, purgeTrialOrg, type PurgePort } from './purge';

const env: TrialToolEnv = {
  projectId: STAGING_PROJECT,
  credentialProjectId: STAGING_PROJECT,
  environmentKind: 'staging',
  emulatorHost: undefined,
  live: true,
};
const now = () => new Date('2027-04-02T10:00:00.000Z');

class FakePort implements PurgePort {
  readonly left = new Map<string, number>();
  readonly written: Record<string, number | string>[] = [];
  rehearsed: string | undefined;
  hold = false;
  /** Throws on this call number of deletePage, once. */
  failAt = -1;
  calls = 0;
  orgDeleted = false;
  constructor(sizes: Record<string, number>) {
    for (const [k, v] of Object.entries(sizes)) this.left.set(k, v);
  }
  collections() {
    return Promise.resolve(['people', 'audit', 'outbox']);
  }
  deletePage(path: string, limit: number) {
    if (this.calls++ === this.failAt) return Promise.reject(new Error('boom'));
    const have = this.left.get(path) ?? 0;
    const n = Math.min(have, limit);
    this.left.set(path, have - n);
    return Promise.resolve(n);
  }
  deleteDoc() {
    this.orgDeleted = true;
    return Promise.resolve(true);
  }
  legalHold() {
    return this.hold ? Promise.resolve(true) : Promise.resolve(false);
  }
  readonly deletedUids: (readonly string[])[] = [];
  readonly deletedSends: (readonly string[])[] = [];
  authUidsOf() {
    return Promise.resolve(['u-1', 'u-2', 'u-3', 'u-4']);
  }
  deleteAuthUsers(uids: readonly string[]) {
    this.deletedUids.push(uids);
    return Promise.resolve(uids.length);
  }
  allowHmacs() {
    return Promise.resolve(['h1', 'h2']);
  }
  deleteLinkSends(hmacs: readonly string[]) {
    this.deletedSends.push(hmacs);
    return Promise.resolve(hmacs.length);
  }
  countDevices() {
    return Promise.resolve(6);
  }
  deleteObjects() {
    return Promise.resolve(2);
  }
  writeDestruction(_id: string, record: Record<string, number | string>) {
    this.written.push(record);
    return Promise.resolve();
  }
  markRehearsed(at: string) {
    this.rehearsed = at;
    return Promise.resolve();
  }
}
const sizes = {
  'orgs/sdsu-trial/people': 4,
  'orgs/sdsu-trial/audit': PAGE * 2 + 5,
  'orgs/sdsu-trial/outbox': PAGE,
};
const run = (p: PurgePort, extra = {}) =>
  purgeTrialOrg(p, {
    orgId: 'sdsu-trial',
    confirm: CONFIRM_TEXT,
    rehearsal: false,
    env,
    now,
    ...extra,
  });
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof PurgeRefused ? e.message : 'UNTYPED';
  }
  return 'OK';
};

it('[R-PRV-033] deletes every collection in pages of 300, the tenant data and the org, and writes one destruction record per collection with counts only', async () => {
  const p = new FakePort(sizes);
  const counts = await run(p);
  expect(counts).toMatchObject({
    people: 4,
    audit: PAGE * 2 + 5,
    outbox: PAGE,
    linkSends: 2,
    authUsers: 4,
    devices: 6,
    objects: 2,
  });
  // Only this org's own Auth users and link-send records are deleted, never the whole tenant.
  expect(p.deletedUids).toEqual([['u-1', 'u-2', 'u-3', 'u-4']]);
  expect(p.deletedSends).toEqual([['h1', 'h2']]);
  expect([...p.left.values()].every((v) => v === 0)).toBe(true);
  expect(p.orgDeleted).toBe(true);
  expect(p.written).toHaveLength(Object.keys(counts).length);
  expect(Object.keys(p.written[0] ?? {}).sort()).toEqual([
    'at',
    'collection',
    'count',
    'rehearsal',
  ]);
});

it('[R-PRV-033] a failure part-way is re-run to completion with nothing deleted twice', async () => {
  const p = new FakePort(sizes);
  p.failAt = 3;
  await expect(run(p)).rejects.toThrow('boom');
  expect(p.orgDeleted).toBe(false);
  const counts = await run(p);
  expect([...p.left.values()].every((v) => v === 0)).toBe(true);
  expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  expect(p.orgDeleted).toBe(true);
  expect((await run(p)).audit).toBe(0);
});

it('[R-PRV-033] refuses without the exact confirmation text, and while a legal hold covers the org, before any delete', async () => {
  const p = new FakePort(sizes);
  expect(await refusal(run(p, { confirm: 'delete sdsu (trial)' }))).toBe(
    'the confirmation text is wrong',
  );
  p.hold = true;
  expect(await refusal(run(p))).toBe('a legal hold covers this org');
  expect(p.calls).toBe(0);
});

it('[R-PRV-033] refuses production: another project, other credentials, a missing or production environment document, the emulator with --live', async () => {
  const p = new FakePort(sizes);
  for (const bad of [
    { projectId: 'scheduler-prod' },
    { credentialProjectId: 'scheduler-prod' },
    { environmentKind: undefined },
    { environmentKind: 'production' },
    { emulatorHost: 'localhost:8080' },
  ])
    expect(await refusal(run(p, { env: { ...env, ...bad } }))).not.toBe('OK');
  expect(p.calls).toBe(0);
  expect(p.orgDeleted).toBe(false);
});

it('[R-PRV-033] a rehearsal runs on a copy org only, and marks the gate on success; the real purge never runs on a copy', async () => {
  const p = new FakePort({});
  expect(await refusal(run(p, { rehearsal: true }))).toBe('a rehearsal runs on a copy org only');
  expect(await refusal(run(p, { orgId: 'rehearsal-1' }))).toBe(
    'a rehearsal copy is not the trial org',
  );
  await run(p, { orgId: 'rehearsal-1', rehearsal: true });
  expect(p.rehearsed).toBe('2027-04-02T10:00:00.000Z');
});

it('[R-PRV-033] every subcollection the org has at run time is drained and gets a destruction record, including enrolmentConfirmations, exportRate and releasedByChange', async () => {
  const names = ['people', 'enrolmentConfirmations', 'exportRate', 'releasedByChange'];
  const p = new FakePort({ ...Object.fromEntries(names.map((n) => [`orgs/sdsu-trial/${n}`, 5])) });
  p.collections = () => Promise.resolve(names);
  const counts = await run(p);
  for (const n of names) expect(counts[n]).toBe(5);
  expect(p.written.map((r) => r['collection'])).toEqual(expect.arrayContaining(names));
});
