import { record } from '@scheduler/engine-audit';
import { IdentityError, resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import {
  NOTIFICATIONS_CATEGORY,
  NotificationsError,
  readPrefs,
  updatePrefs,
} from '@scheduler/engine-notifications';
import type { TemplateKind } from '@scheduler/engine-notifications';
import { countRead, readInput } from './api-common';
import type { NotificationsRuntime } from './notifications-handlers';
import { prefsUpdate } from './notifications-handlers';

/** The four notices a person may switch off, as the screen names them and as Notifications does. */
export const MUTED_KIND: Readonly<Record<string, TemplateKind>> = {
  slotsOpen: 'slots_open',
  slotReopened: 'host_slot_reopened',
  examReminder: 'event_reminder',
  weeklySummary: 'weekly_summary',
};

/** Switches that exist only for a professor: an ISA's "a spot reopens" alert is required (LR12-2). */
const HOST_ONLY: readonly string[] = ['slotReopened'];
const isHost = (ctx: Ctx): boolean => Object.values(ctx.units).some((r) => r.includes('host'));
const nameOk = (n: unknown, ctx: Ctx): n is string =>
  typeof n === 'string' && Object.hasOwn(MUTED_KIND, n) && (!HOST_ONLY.includes(n) || isHost(ctx));

const clock = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const session = (rawToken: unknown, rt: NotificationsRuntime): Promise<Ctx> =>
  rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));

/** Legal LB-3: in the records-only 30 days no preference or feed link can change (R-ACC-038). */
// @rule R-ACC-038
const writeSession = async (rawToken: unknown, rt: NotificationsRuntime): Promise<Ctx> => {
  const ctx = await session(rawToken, rt);
  if (ctx.recordsOnly === true)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  return ctx;
};

const feedPointer = (ctx: Ctx): string => `orgs/${ctx.orgId}/people/${ctx.pid}/feed/current`;

/**
 * A trial person whose host or coordinator role is withheld for want of a phone factor is told so
 * here, on the call the web already makes on load; the web then shows phone setup (R-SEC-068).
 */
// @rule R-SEC-068
export function secondFactor(ctx: Ctx): { needsSecondFactor?: true; unlocks?: readonly string[] } {
  const roles = ctx.withheldRoles ?? [];
  return roles.length === 0 ? {} : { needsSecondFactor: true, unlocks: [...roles] };
}

/** The screen's view of the preferences: what is muted, and whether a calendar link is live. */
async function view(ctx: Ctx, rt: NotificationsRuntime) {
  return rt.run(async (tx) => {
    const prefs = await readPrefs(tx, ctx.orgId, ctx.pid);
    const active = (await tx.get<unknown>(feedPointer(ctx))) !== undefined;
    const muted = Object.entries(MUTED_KIND)
      .filter(([name, kind]) => nameOk(name, ctx) && prefs.mutedKinds.includes(kind))
      .map(([name]) => name);
    return { muted, calendarFeedActive: active, ...secondFactor(ctx) };
  });
}

/** Callable `prefs.get` (R-API-015): the caller's own preferences, defaults when never set. */
// @rule R-API-015
export async function prefsGet(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  readInput(data, []);
  const ctx = await session(rawToken, rt);
  await rt.run((tx) => countRead(tx, ctx, rt.now().getTime()));
  return view(ctx, rt);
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
  const ctx = await writeSession(rawToken, rt);
  const kinds = names.map((n) => (nameOk(n, ctx) ? MUTED_KIND[n] : undefined));
  if (!Array.isArray(muted) || kinds.some((k) => k === undefined))
    throw new NotificationsError('INVALID_INPUT', 'That notice cannot be switched off.');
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
  const ctx = await writeSession(rawToken, rt);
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
