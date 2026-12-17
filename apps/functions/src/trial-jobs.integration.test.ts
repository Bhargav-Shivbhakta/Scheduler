import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { auditsOf, cfg, T, trialRuntime } from './trial-handlers.fakes';
import { runTrialErase, runTrialLapse } from './trial-jobs';
import { trialAdminRemove } from './trial-handlers';

let rt: MemoryRuntime;
const trees: string[] = [];
const port = {
  deletePersonTree: (_o: string, pid: string) => {
    if (pid === 'broken') return Promise.reject(new Error('boom'));
    trees.push(pid);
    return Promise.resolve();
  },
};

beforeEach(() => {
  rt = trialRuntime();
  trees.length = 0;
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
    hmac: 'h2',
    dueBy: 'x',
  });
  expect(await runTrialErase(rt, port)).toEqual({ done: 1, failed: 1 });
  expect(trees).toEqual(['fresh']);
  expect(rt.docs.has(`${T}/people/fresh`)).toBe(false);
  expect(rt.docs.has(`${T}/emailIndex/fresh@sdsu.edu`)).toBe(false);
  expect(JSON.stringify(rt.docs.get(`${T}/trialDestruction/fresh`))).not.toContain('fresh@');
  expect(rt.docs.has(`${T}/trialErase/broken`)).toBe(true);
  expect(auditsOf(rt, 'trialAdmin.erase')).toHaveLength(1);
});

it('[R-ACC-022] both jobs do nothing on a project with no trial org', async () => {
  rt.docs.delete(T);
  expect(await runTrialLapse(rt, cfg)).toEqual({ done: 0, failed: 0 });
  expect(await runTrialErase(rt, port)).toEqual({ done: 0, failed: 0 });
});
