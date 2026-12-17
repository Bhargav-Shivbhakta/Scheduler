import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { emailHmac } from '@scheduler/engine-identity';
import { auditsOf, cfg, PEPPER, T, trialRuntime } from './trial-handlers.fakes';
import { runTrialAlerts, runTrialErase, runTrialLapse } from './trial-jobs';
import { trialAdminRemove } from './trial-handlers';

let rt: MemoryRuntime;
const trees: string[] = [];
const authDeleted: string[] = [];
const port = {
  deletePersonTree: (_o: string, pid: string) => {
    if (pid === 'broken') return Promise.reject(new Error('boom'));
    trees.push(pid);
    return Promise.resolve();
  },
  deleteAuthUser: (uid: string) => {
    authDeleted.push(uid);
    return Promise.resolve(1);
  },
  scrub: () => Promise.resolve({ outbox: 3, audit: 2 }),
};

beforeEach(() => {
  rt = trialRuntime();
  trees.length = 0;
  authDeleted.length = 0;
  rt.put(`${T}/trialMeta/testers`, { pids: ['coord', 'prof', 'isa', 'fresh'] });
});

it('[R-ACC-022] the lapse job removes and queues the erase of an invite not agreed within 14 days and leaves agreed ones', async () => {
  const fresh = rt.docs.get(`${T}/people/fresh`) as object;
  rt.put(`${T}/people/fresh`, { ...fresh, createdAt: '2025-12-01T00:00:00.000Z' });
  expect(await runTrialLapse(rt, cfg)).toEqual({ done: 1, failed: 0 });
  expect(rt.docs.get(`${T}/people/fresh`)).toMatchObject({ status: 'removed' });
  expect(rt.docs.get(`${T}/trialErase/fresh`)).toBeDefined();
  expect(rt.docs.get(`${T}/people/isa`)).toMatchObject({ status: 'active' });
  expect(auditsOf(rt, 'trialAdmin.remove')).toHaveLength(1);
});

it('[R-ACC-022] the erase job deletes each queued tester, writes counts only, and one failing tester does not stop the others', async () => {
  await trialAdminRemove('tOwner', { email: 'isa@sdsu.edu', erase: true }, rt, cfg).catch(() => 0);
  rt.put(`${T}/trialErase/broken`, {
    pid: 'broken',
    emailLower: 'b@sdsu.edu',
    hmac: 'h',
    dueBy: 'x',
  });
  rt.put(`${T}/trialMeta/erasing`, { pids: ['broken', 'fresh'] });
  rt.put(`${T}/trialErase/fresh`, {
    pid: 'fresh',
    emailLower: 'fresh@sdsu.edu',
    hmac: emailHmac(PEPPER, 'fresh@sdsu.edu'),
    dueBy: 'x',
  });
  expect(await runTrialErase(rt, port)).toEqual({ done: 1, failed: 1 });
  expect(trees).toEqual(['fresh']);
  expect(rt.docs.has(`${T}/people/fresh`)).toBe(false);
  expect(rt.docs.has(`${T}/emailIndex/${emailHmac(PEPPER, 'fresh@sdsu.edu')}`)).toBe(false);
  expect(JSON.stringify(rt.docs.get(`${T}/trialDestruction/fresh`))).not.toContain('fresh@');
  // Counted from real data: the person, the one membership, the index and allow docs that existed.
  expect(rt.docs.get(`${T}/trialDestruction/fresh`)).toMatchObject({
    people: 1,
    memberships: 1,
    index: 1,
    authUsers: 1,
    outbox: 3,
    audit: 2,
  });
  expect(authDeleted).toEqual(['uid-fresh']);
  expect(rt.docs.has(`${T}/trialErase/broken`)).toBe(true);
  expect(auditsOf(rt, 'trialAdmin.erase')).toHaveLength(1);
});

it('[R-ACC-022] both jobs do nothing on a project with no trial org', async () => {
  rt.docs.delete(T);
  expect(await runTrialLapse(rt, cfg)).toEqual({ done: 0, failed: 0 });
  expect(await runTrialErase(rt, port)).toEqual({ done: 0, failed: 0 });
});

it('[R-ACC-025] a failed erase, an erase past its 7-day deadline and a purge 5 days after the end each raise one alert', async () => {
  const logged: string[] = [];
  const log = (m: string, d: Record<string, unknown>) =>
    void logged.push(`${m}:${String(d['kind'])}`);
  expect(await runTrialAlerts(rt, { done: 0, failed: 0 }, log)).toEqual([]);
  rt.put(`${T}/trialErase/late`, {
    pid: 'late',
    emailLower: 'l@sdsu.edu',
    hmac: 'h',
    dueBy: '2026-01-01T00:00:00.000Z',
  });
  rt.put(`${T}/trialMeta/erasing`, { pids: ['late'] });
  const org = rt.docs.get(T) as { trialEndsAt: Date };
  rt.put(T, { ...org, trialEndsAt: new Date('2025-12-01T00:00:00Z') });
  const alerts = await runTrialAlerts(rt, { done: 0, failed: 2 }, log);
  expect(alerts.map((a) => a.kind)).toEqual(['erase_failed', 'erase_overdue', 'purge_overdue']);
  expect(logged).toHaveLength(3);
  expect([...rt.docs.keys()].filter((k) => k.startsWith('system/trialAlerts/'))).toHaveLength(3);
});
