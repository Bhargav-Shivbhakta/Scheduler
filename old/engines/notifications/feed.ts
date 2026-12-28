import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sha256Hex } from './hash';
import { record } from '../audit';
import type { Ctx } from '../identity';
import { buildIcs } from './ics';
import { allowField } from './prefs';
import { feedPathOf, feedPointerPathOf, requireId } from './paths';
import type { Clock, FeedPort, NotificationsTx, RateLimitPort, TxRunner } from './ports';
import { NOTIFICATIONS_CATEGORY } from './types';

const TOKEN = /^([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{43})$/;

interface FeedDoc {
  readonly pid: string;
  readonly hash: string;
  readonly createdAt: string;
}

export interface FeedResponse {
  readonly status: 200 | 404 | 429;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/** The caches must never keep a feed (Legal N10-5). */
const HEADERS = { 'Cache-Control': 'no-store' } as const;
const NOT_FOUND: FeedResponse = { status: 404, headers: HEADERS, body: '' };

/**
 * The feed URL for a request path with the token hidden, for request logs (Legal N10-5). Any
 * `/ics/...` path becomes `/ics/[redacted]`; other paths are unchanged.
 */
export function redactFeedPath(path: string): string {
  return path.startsWith('/ics/') ? '/ics/[redacted]' : path;
}

export interface RotateDeps extends Clock {
  readonly random?: (n: number) => Uint8Array;
}

/**
 * Gives the person a new private feed token and ends the old one (R-NOT-013). The token is 256
 * random bits behind the organization ID; only its SHA-256 is stored, so the stored value cannot
 * rebuild the URL. The token is returned once and never stored or logged.
 */
// @rule R-NOT-013
export async function rotateFeedToken(
  ctx: Ctx,
  tx: NotificationsTx,
  deps: RotateDeps,
): Promise<{ readonly token: string }> {
  const org = requireId(ctx.orgId, 'organization');
  const pid = requireId(ctx.pid, 'person');
  const old = await tx.get<{ hash: string }>(feedPointerPathOf(org, pid));
  if (old !== undefined) tx.delete(feedPathOf(org, old.hash));
  const secret = Buffer.from((deps.random ?? randomBytes)(32)).toString('base64url');
  const token = `${org}.${secret}`;
  const hash = sha256Hex(token);
  const at = deps.now().toISOString();
  tx.set(feedPathOf(org, hash), { pid, hash, createdAt: at });
  tx.set(feedPointerPathOf(org, pid), { hash, createdAt: at });
  await record(
    tx,
    org,
    {
      actorId: pid,
      action: 'feed.rotated',
      target: feedPointerPathOf(org, pid),
      categories: [NOTIFICATIONS_CATEGORY],
      subjectIds: [pid],
    },
    { ...deps, allowField },
  );
  return { token };
}

export interface FeedDeps extends Clock {
  readonly run: TxRunner;
  readonly feed: FeedPort;
  readonly limiter: RateLimitPort;
}

async function lookup(d: FeedDeps, org: string, hash: string): Promise<FeedDoc | undefined> {
  const doc = await d.run((tx) => tx.get<FeedDoc>(feedPathOf(org, hash)));
  const same =
    doc !== undefined &&
    doc.hash.length === hash.length &&
    timingSafeEqual(Buffer.from(doc.hash), Buffer.from(hash));
  return same ? doc : undefined;
}

/**
 * Serves `/ics/{token}`: the person's own assignments and nothing else (R-NOT-012), generated at
 * request time so claims, drops and changes show up at once. Every failure is the same empty 404,
 * so a caller learns nothing about which tokens exist. The feed ends when the person no longer
 * holds a role.
 */
// @rule R-NOT-012
export async function calendarFeed(token: unknown, d: FeedDeps): Promise<FeedResponse> {
  const m = typeof token === 'string' ? TOKEN.exec(token) : null;
  if (m === null) return NOT_FOUND;
  const hash = sha256Hex(token as string);
  if (!(await d.limiter.allow(hash))) return { status: 429, headers: HEADERS, body: '' };
  const doc = await lookup(d, m[1] as string, hash);
  if (doc === undefined) return NOT_FOUND;
  const own = await d.feed.ownAssignments(m[1] as string, doc.pid);
  if (!own.active) return NOT_FOUND;
  const headers = { ...HEADERS, 'Content-Type': 'text/calendar; charset=utf-8' };
  return { status: 200, headers, body: buildIcs(own.items, d.now()) };
}
