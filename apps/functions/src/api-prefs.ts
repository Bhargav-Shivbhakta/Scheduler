import { record } from '@scheduler/engine-audit';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import {
  NOTIFICATIONS_CATEGORY,
  NotificationsError,
  readPrefs,
  updatePrefs,
} from '@scheduler/engine-notifications';
import type { TemplateKind } from '@scheduler/engine-notifications';
import { readInput } from './api-common';
import type { NotificationsRuntime } from './notifications-handlers';
import { prefsUpdate } from './notifications-handlers';

/** The four notices a person may switch off, as the screen names them and as Notifications does. */
export const MUTED_KIND: Readonly<Record<string, TemplateKind>> = {
  slotsOpen: 'slots_open',
  slotReopened: 'host_slot_reopened',
  examReminder: 'slot_claimed',
  weeklySummary: 'weekly_summary',
};

const clock = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const session = (rawToken: unknown, rt: NotificationsRuntime): Promise<Ctx> =>
  rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));

const feedPointer = (ctx: Ctx): string => `orgs/${ctx.orgId}/people/${ctx.pid}/feed/current`;

/** The screen's view of the preferences: what is muted, and whether a calendar link is live. */
async function view(ctx: Ctx, rt: NotificationsRuntime) {
  return rt.run(async (tx) => {
    const prefs = await readPrefs(tx, ctx.orgId, ctx.pid);
    const active = (await tx.get<unknown>(feedPointer(ctx))) !== undefined;
    const muted = Object.entries(MUTED_KIND)
      .filter(([, kind]) => prefs.mutedKinds.includes(kind))
      .map(([name]) => name);
    return { muted, calendarFeedActive: active };
  });
}

/** Callable `prefs.get` (R-API-015): the caller's own preferences, defaults when never set. */
// @rule R-API-015
export async function prefsGet(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  readInput(data, []);
  return view(await session(rawToken, rt), rt);
}

/**
 * Callable `prefs.update`. The screen sends `{muted}`: only the four optional notices can be named,
 * so a required one is refused (P-60). Notifications' own full shape still works unchanged.
 */
// @rule R-API-015, R-API-017
export async function prefsUpdateAny(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  const web = typeof data === 'object' && data !== null && 'muted' in data;
  if (!web) return prefsUpdate(rawToken, data, rt);
  const { muted } = readInput(data, ['muted']);
  const names = Array.isArray(muted) ? (muted as unknown[]) : [];
  const kinds = names.map((n) => (typeof n === 'string' ? MUTED_KIND[n] : undefined));
  if (!Array.isArray(muted) || kinds.some((k) => k === undefined))
    throw new NotificationsError('INVALID_INPUT', 'That notice cannot be switched off.');
  const ctx = await session(rawToken, rt);
  await rt.run(async (tx) => {
    const current = await readPrefs(tx, ctx.orgId, ctx.pid);
    const q = current.quietHours;
    const quietHours = q === null ? null : { start: clock(q.startMinute), end: clock(q.endMinute) };
    await updatePrefs(ctx, { ...current, quietHours, mutedKinds: kinds as TemplateKind[] }, tx, rt);
  });
  return view(ctx, rt);
}

/** Callable `calendar.revoke` (R-API-015): ends the caller's calendar link; asked twice, same answer. */
// @rule R-API-015
export async function calendarRevoke(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  readInput(data, []);
  const ctx = await session(rawToken, rt);
  await rt.run(async (tx) => {
    const pointer = await tx.get<{ hash?: unknown }>(feedPointer(ctx));
    if (pointer === undefined || typeof pointer.hash !== 'string') return;
    tx.delete(`orgs/${ctx.orgId}/calendarFeeds/${pointer.hash}`);
    tx.delete(feedPointer(ctx));
    const entry = {
      actorId: ctx.pid,
      action: 'feed.revoked',
      target: feedPointer(ctx),
      categories: [NOTIFICATIONS_CATEGORY],
      subjectIds: [ctx.pid],
    };
    await record(tx, ctx.orgId, entry, { ...rt, allowField: () => false });
  });
  return { revoked: true as const };
}
