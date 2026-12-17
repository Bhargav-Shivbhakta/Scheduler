import { expect, it } from 'vitest';
import {
  DEVICE_RETENTION_DAYS,
  DEVICE_SLOTS,
  forgetDevice,
  registerDevice,
  runDeviceCleanup,
  unregisterDevice,
} from './devices';
import { devicePathOf } from './paths';
import { ORG, World } from './testing.ports.fakes';

const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };
const tok = (n: number) => `token-number-${String(n).padStart(8, '0')}`;
const slotsOf = (w: World) => w.store.paths(`orgs/${ORG}/people/pw1/devices/`);
const register = (w: World, token: string) => w.run((tx) => registerDevice(ctx, { token }, tx, w));
const docOf = (w: World, slot: string) =>
  w.store.at<{ token: string; expiresAt: string }>(devicePathOf(ORG, 'pw1', slot));

it('registers a device for the caller only, expiring 60 days after the last registration', async () => {
  const w = new World();
  expect(await register(w, tok(1))).toEqual({ devices: 1 });
  expect(DEVICE_SLOTS).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
  const d = docOf(w, 'd1') as { token: string; expiresAt: string };
  expect(d.token).toBe(tok(1));
  expect(Date.parse(d.expiresAt) - w.clock).toBe(DEVICE_RETENTION_DAYS * 86_400_000);
  w.clock += 86_400_000;
  expect(await register(w, tok(1))).toEqual({ devices: 1 });
  expect(slotsOf(w)).toHaveLength(1);
  expect((docOf(w, 'd1') as { expiresAt: string }).expiresAt > d.expiresAt).toBe(true);
});

it('keeps five devices, replacing the oldest for a sixth', async () => {
  const w = new World();
  for (let n = 1; n <= 5; n += 1) {
    await register(w, tok(n));
    w.clock += 1000;
  }
  expect(await register(w, tok(6))).toEqual({ devices: 5 });
  expect(slotsOf(w)).toHaveLength(5);
  expect(docOf(w, 'd1')?.token).toBe(tok(6));
});

it('reuses the place of an expired device before replacing a live one', async () => {
  const w = new World();
  for (let n = 1; n <= 5; n += 1) await register(w, tok(n));
  w.store.seed(devicePathOf(ORG, 'pw1', 'd3'), {
    token: tok(3),
    registeredAt: 'x',
    expiresAt: '2000-01-01T00:00:00.000Z',
  });
  await register(w, tok(9));
  expect(docOf(w, 'd3')?.token).toBe(tok(9));
});

it('never writes the token to the audit entry', async () => {
  const w = new World();
  await register(w, tok(1));
  const entries = w.store.paths(`orgs/${ORG}/audit/`).map((p) => JSON.stringify(w.store.at(p)));
  expect(entries).toHaveLength(1);
  expect(entries[0]).toContain('device.registered');
  expect(entries[0]).not.toContain(tok(1));
});

it('refuses a token that is not a plain device token, and a caller without valid IDs', async () => {
  const w = new World();
  for (const bad of ['short', 'has space in it xxxxxxxxxxxx', 5, undefined, 'x'.repeat(5000)])
    await expect(register(w, bad as string)).rejects.toThrow('device token');
  await expect(w.run((tx) => registerDevice(ctx, null, tx, w))).rejects.toThrow('device token');
  await expect(
    w.run((tx) => registerDevice({ ...ctx, pid: '../x' }, { token: tok(1) }, tx, w)),
  ).rejects.toThrow('person');
});

it('unregisters only the named device of the caller, and a missing one is fine', async () => {
  const w = new World();
  await register(w, tok(1));
  await register(w, tok(2));
  expect(await w.run((tx) => unregisterDevice(ctx, { token: tok(1) }, tx, w))).toEqual({
    devices: 1,
  });
  expect(slotsOf(w)).toHaveLength(1);
  expect(await w.run((tx) => unregisterDevice(ctx, { token: tok(7) }, tx, w))).toEqual({
    devices: 1,
  });
  await expect(
    w.run((tx) => unregisterDevice({ ...ctx, orgId: '' }, { token: tok(1) }, tx, w)),
  ).rejects.toThrow('organization');
});

it('forgets a token the push service called dead, and nothing else', async () => {
  const w = new World();
  await register(w, tok(1));
  await register(w, tok(2));
  expect(await w.run((tx) => forgetDevice(tx, ORG, 'pw1', tok(1)))).toBe(true);
  expect(await w.run((tx) => forgetDevice(tx, ORG, 'pw1', tok(1)))).toBe(false);
  expect(slotsOf(w)).toHaveLength(1);
});

it('sweeps expired records, but not one that was registered again after the listing', async () => {
  const w = new World();
  await register(w, tok(1));
  await register(w, tok(2));
  w.store.seed(devicePathOf(ORG, 'pw1', 'd1'), {
    token: tok(1),
    registeredAt: 'x',
    expiresAt: '2000-01-01T00:00:00.000Z',
  });
  const listed = [
    { orgId: ORG, pid: 'pw1', slot: 'd1' },
    { orgId: ORG, pid: 'pw1', slot: 'd2' },
    { orgId: ORG, pid: 'pw1', slot: 'd4' },
  ];
  const devices = { listExpired: () => Promise.resolve(listed) };
  expect(await runDeviceCleanup({ run: w.run, devices, now: w.now })).toBe(1);
  expect(slotsOf(w)).toEqual([devicePathOf(ORG, 'pw1', 'd2')]);
});
