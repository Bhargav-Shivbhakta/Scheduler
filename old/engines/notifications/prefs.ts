import { record } from '../audit';
import type { Ctx } from '../identity';
import { invalidInput, NotificationsError, recordInvalid } from './errors';
import { prefsPathOf, requireId, settingsPathOf } from './paths';
import type { Clock, NotificationsTx } from './ports';
import { cleanQuiet } from './quiet';
import { isTemplateKind, MUTABLE_KINDS, type TemplateKind } from './templates';
import { DEFAULT_PREFS, DEFAULT_QUIET, NOTIFICATIONS_CATEGORY } from './types';
import type { PrefsDoc, QuietHours, SettingsDoc } from './types';

const MAX_MUTED = 30;
const FIELDS = new Set([
  'prefs',
  'prefs.push',
  'prefs.email',
  'prefs.digest',
  'prefs.quietHoursSet',
  'prefs.mutedKinds',
  'quietStart',
  'quietEnd',
]);
export const allowField = (path: string): boolean => FIELDS.has(path);

/** What `updatePrefs` takes: channels, quiet hours, digest and the muted kinds. */
export interface PrefsInput {
  readonly push: boolean;
  readonly email: boolean;
  readonly quietHours: { readonly start: string; readonly end: string } | null;
  readonly mutedKinds: readonly string[];
  readonly digest: 'weekly' | 'off';
}

function cleanMuted(value: unknown): TemplateKind[] {
  if (!Array.isArray(value) || value.length > MAX_MUTED)
    throw invalidInput('The muted list must be a short list.');
  const kinds = value as unknown[];
  for (const k of kinds) {
    if (!isTemplateKind(k) || !MUTABLE_KINDS.includes(k))
      throw new NotificationsError('INVALID_INPUT', 'That notice cannot be switched off.');
  }
  return [...new Set(kinds as TemplateKind[])];
}

const bool = (v: unknown, what: string): boolean => {
  if (typeof v !== 'boolean') throw invalidInput(`The ${what} setting must be true or false.`);
  return v;
};

export function cleanPrefs(raw: unknown, now: Date): PrefsDoc {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw invalidInput('The preferences must be an object.');
  const p = { ...(raw as Record<string, unknown>) };
  if (p['digest'] !== 'weekly' && p['digest'] !== 'off')
    throw invalidInput('The digest setting must be weekly or off.');
  return {
    push: bool(p['push'], 'push'),
    email: bool(p['email'], 'email'),
    quietHours: p['quietHours'] === null ? null : cleanQuiet(p['quietHours']),
    mutedKinds: cleanMuted(p['mutedKinds']),
    digest: p['digest'],
    updatedAt: now.toISOString(),
  };
}

/**
 * The person sets their own preferences (R-NOT-009). Only mutable kinds can be muted: urgent
 * alerts and required notices never can (R-NOT-010, Legal N10-4). Audited in the same
 * transaction; the entry holds settings only, never an address or a token.
 */
export async function updatePrefs(
  ctx: Ctx,
  input: PrefsInput,
  tx: NotificationsTx,
  clock: Clock,
): Promise<PrefsDoc> {
  const org = requireId(ctx.orgId, 'organization');
  const pid = requireId(ctx.pid, 'person');
  const doc = cleanPrefs(input, clock.now());
  const path = prefsPathOf(org, pid);
  tx.set(path, doc);
  await record(
    tx,
    org,
    {
      actorId: pid,
      action: 'prefs.updated',
      target: path,
      categories: [NOTIFICATIONS_CATEGORY],
      after: {
        prefs: {
          push: doc.push,
          email: doc.email,
          digest: doc.digest,
          quietHoursSet: doc.quietHours !== null,
          mutedKinds: [...doc.mutedKinds],
        },
      },
      subjectIds: [pid],
    },
    { ...clock, allowField },
  );
  return doc;
}

const isQuiet = (q: unknown): q is QuietHours => {
  const v = q as QuietHours | null;
  const ok = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1440;
  return v !== null && typeof v === 'object' && ok(v.startMinute) && ok(v.endMinute);
};

/** The stored preferences, or the defaults when the person never set any. A bad record throws. */
export async function readPrefs(
  tx: NotificationsTx,
  orgId: string,
  pid: string,
): Promise<Omit<PrefsDoc, 'updatedAt'>> {
  const d = await tx.get<PrefsDoc>(prefsPathOf(orgId, pid));
  if (d === undefined) return DEFAULT_PREFS;
  const kindsOk = Array.isArray(d.mutedKinds) && d.mutedKinds.every(isTemplateKind);
  const quietOk = d.quietHours === null || isQuiet(d.quietHours);
  const ok = typeof d.push === 'boolean' && typeof d.email === 'boolean' && kindsOk && quietOk;
  if (!ok || (d.digest !== 'weekly' && d.digest !== 'off'))
    throw recordInvalid('The stored preferences are not valid.');
  return d;
}

/** The organization's quiet hours; the default 22:00 to 07:00 when none were set. */
export async function readOrgQuiet(tx: NotificationsTx, orgId: string): Promise<QuietHours> {
  const d = await tx.get<SettingsDoc>(settingsPathOf(orgId));
  if (d === undefined) return DEFAULT_QUIET;
  if (!isQuiet(d.quiet)) throw recordInvalid('The stored quiet hours are not valid.');
  return d.quiet;
}

/** An organization admin sets the quiet hours that apply to everyone (Legal N10-3). Audited. */
export async function setOrgQuietHours(
  ctx: Ctx,
  quiet: { readonly start: string; readonly end: string },
  tx: NotificationsTx,
  clock: Clock,
): Promise<QuietHours> {
  const org = requireId(ctx.orgId, 'organization');
  if (!ctx.oa)
    throw new NotificationsError('NOT_AUTHORIZED', 'Only an organization admin can do this.');
  const q = cleanQuiet(quiet);
  tx.set(settingsPathOf(org), { quiet: q, updatedAt: clock.now().toISOString() });
  await record(
    tx,
    org,
    {
      actorId: requireId(ctx.pid, 'person'),
      action: 'notificationSettings.updated',
      target: settingsPathOf(org),
      categories: [NOTIFICATIONS_CATEGORY],
      after: { quietStart: q.startMinute, quietEnd: q.endMinute },
    },
    { ...clock, allowField },
  );
  return q;
}
