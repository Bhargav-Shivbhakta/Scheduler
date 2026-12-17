import { record } from '../audit';
import type { Ctx } from '../identity';
import { invalidInput } from './errors';
import { devicePathOf, requireId } from './paths';
import type {
  Clock,
  DeviceIndex,
  DeviceRef,
  Log,
  NotificationsTx,
  QueueTx,
  TxRunner,
} from './ports';
import { MAX_DEVICES, NOTIFICATIONS_CATEGORY } from './types';

/** A device record stays for 60 days after the app last registered it (Legal N10-7). */
export const DEVICE_RETENTION_DAYS = 60;
const DAY = 86_400_000;
const SWEEP_LIMIT = 500;
const TOKEN = /^[A-Za-z0-9_:.-]{20,4096}$/;

/** The five fixed places a person's devices live, so any of them can be removed without a listing. */
export const DEVICE_SLOTS: readonly string[] = Array.from(
  { length: MAX_DEVICES },
  (_, i) => `d${i + 1}`,
);

interface DeviceDoc {
  readonly token: string;
  readonly registeredAt: string;
  readonly expiresAt: string;
}

const allowDevice = (path: string): boolean => path === 'devices' || path === 'devices.count';

function cleanToken(input: unknown): string {
  const token = (input as { token?: unknown } | null)?.token;
  if (typeof token !== 'string' || !TOKEN.test(token))
    throw invalidInput('The device token is not valid.');
  return token;
}

async function slots(tx: Pick<QueueTx, 'get'>, org: string, pid: string) {
  return Promise.all(
    DEVICE_SLOTS.map(async (slot) => ({
      slot,
      path: devicePathOf(org, pid, slot),
      doc: await tx.get<DeviceDoc>(devicePathOf(org, pid, slot)),
    })),
  );
}

/** The place for a new token: its own, else a free or expired one, else the oldest device. */
function placeFor(found: Awaited<ReturnType<typeof slots>>, token: string, now: string) {
  const own = found.find((f) => f.doc?.token === token);
  const free = found.find((f) => f.doc === undefined || f.doc.expiresAt <= now);
  const oldest = [...found].sort((a, b) =>
    String(a.doc?.registeredAt).localeCompare(String(b.doc?.registeredAt)),
  )[0];
  return (own ?? free ?? oldest) as (typeof found)[number];
}

async function trail(tx: NotificationsTx, clock: Clock, ctx: Ctx, action: string, count: number) {
  const target = `orgs/${ctx.orgId}/people/${ctx.pid}/devices`;
  await record(
    tx,
    ctx.orgId,
    {
      actorId: ctx.pid,
      action,
      target,
      categories: [NOTIFICATIONS_CATEGORY],
      after: { devices: { count } },
      subjectIds: [ctx.pid],
    },
    { ...clock, allowField: allowDevice },
  );
}

/**
 * The person registers a device for push, for their own account only (the caller's own ID is the
 * only one used). Up to 5 devices; a sixth replaces the oldest. The record expires 60 days after
 * the last registration. The token is stored once and is never logged or put in the audit entry.
 */
export async function registerDevice(
  ctx: Ctx,
  input: unknown,
  tx: NotificationsTx,
  clock: Clock,
): Promise<{ readonly devices: number }> {
  const org = requireId(ctx.orgId, 'organization');
  const pid = requireId(ctx.pid, 'person');
  const token = cleanToken(input);
  const now = clock.now();
  const found = await slots(tx, org, pid);
  const place = placeFor(found, token, now.toISOString());
  const doc: DeviceDoc = {
    token,
    registeredAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + DEVICE_RETENTION_DAYS * DAY).toISOString(),
  };
  tx.set(place.path, doc);
  const count = found.filter((f) => f.doc !== undefined && f.path !== place.path).length + 1;
  await trail(tx, clock, ctx, 'device.registered', count);
  return { devices: count };
}

/** The person removes one of their own devices (sign-out); a token that is not there is fine. */
export async function unregisterDevice(
  ctx: Ctx,
  input: unknown,
  tx: NotificationsTx,
  clock: Clock,
): Promise<{ readonly devices: number }> {
  const org = requireId(ctx.orgId, 'organization');
  const pid = requireId(ctx.pid, 'person');
  const token = cleanToken(input);
  const found = await slots(tx, org, pid);
  const mine = found.find((f) => f.doc?.token === token);
  if (mine !== undefined) tx.delete(mine.path);
  const count = found.filter((f) => f.doc !== undefined && f !== mine).length;
  await trail(tx, clock, ctx, 'device.unregistered', count);
  return { devices: count };
}

/** The push service said the token is dead: forget it (no audit entry; nothing personal changed). */
export async function forgetDevice(
  tx: QueueTx,
  orgId: string,
  pid: string,
  token: string,
): Promise<boolean> {
  const org = requireId(orgId, 'organization');
  const hit = (await slots(tx, org, requireId(pid, 'person'))).find((f) => f.doc?.token === token);
  if (hit === undefined) return false;
  tx.delete(hit.path);
  return true;
}

/** A person was removed: every device record goes (Legal N10-7). */
export function removeAllDevices(tx: QueueTx, orgId: string, pid: string): void {
  const org = requireId(orgId, 'organization');
  const person = requireId(pid, 'person');
  for (const slot of DEVICE_SLOTS) tx.delete(devicePathOf(org, person, slot));
}

/** Most pages one sweep reads; the rest waits for the next daily run. */
const MAX_SWEEP_PAGES = 40;

/** The retention sweep (daily): deletes every device record past its expiry, a page at a time. */
export async function runDeviceCleanup(d: {
  readonly run: TxRunner;
  readonly devices: DeviceIndex;
  readonly now: () => Date;
  readonly log?: Log;
}): Promise<number> {
  const now = d.now().toISOString();
  let removed = 0;
  for (let page = 0; page < MAX_SWEEP_PAGES; page += 1) {
    const due = await d.devices.listExpired(now, SWEEP_LIMIT);
    let progress = 0;
    for (const ref of due) {
      try {
        progress += await d.run((tx) => dropExpired(tx, ref, now));
      } catch {
        // One unreadable record must not stop the sweep (R-NOT-027).
        d.log?.('ops alert: device record could not be swept', { devices: 1 });
      }
    }
    removed += progress;
    if (due.length < SWEEP_LIMIT || progress === 0) break;
  }
  return removed;
}

async function dropExpired(tx: QueueTx, ref: DeviceRef, now: string): Promise<number> {
  const path = devicePathOf(ref.orgId, ref.pid, ref.slot);
  const doc = await tx.get<DeviceDoc>(path);
  // Re-read inside the transaction: a device registered again since the listing stays.
  if (doc === undefined || doc.expiresAt > now) return 0;
  tx.delete(path);
  return 1;
}
