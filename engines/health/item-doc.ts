import { invalidInput, recordInvalid } from './errors';
import type { Audience, Finding, ItemCategory, CheckId } from './types';
import { CHECK_IDS, MAX_OPEN_PER_UNIT } from './types';
import { asRecord, isId, parseUnitPath } from './validate';

export interface ItemDoc {
  readonly kind: CheckId;
  readonly targetPath: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly status: 'open' | 'resolved';
  readonly resolvedAt?: string;
  readonly resolvedHow?: 'condition_cleared' | 'by_action';
  readonly category: ItemCategory;
  readonly audience: Audience;
  readonly subjectIds: readonly string[];
  readonly labels: Readonly<Record<string, string>>;
}

const SEGMENT = /^[A-Za-z0-9_.-]{1,128}$/;
const MAX_SUBJECTS = 10;
const MAX_LABELS = 6;
const MAX_LABEL = 80;
const CATEGORIES: readonly string[] = ['attendance', 'hours', 'bookings'];

/** Fails closed on a finding that is not well formed, before anything is stored. */
export function checkFinding(orgId: string, f: Finding): Finding {
  const parts = typeof f.targetPath === 'string' ? f.targetPath.split('/') : [];
  const okPath =
    parts.length >= 3 &&
    parts[0] === 'orgs' &&
    parts[1] === orgId &&
    parts.every((s) => SEGMENT.test(s) && s !== '.' && s !== '..');
  if (!okPath) throw invalidInput('The item target must be a full path inside the organization.');
  if (!(CHECK_IDS as readonly string[]).includes(f.checkId)) throw invalidInput('Unknown check.');
  if (!CATEGORIES.includes(f.category)) throw invalidInput('The item category is not valid.');
  if (f.audience !== 'ops' && f.audience !== 'coordinator' && f.audience !== 'info')
    throw invalidInput('The item audience is not valid.');
  if (f.audience !== 'ops' && parseUnitPath(f.unitPath).orgId !== orgId)
    throw invalidInput('The unit path is not in this organization.');
  const subjects = Array.isArray(f.subjectIds) ? f.subjectIds : [];
  if (subjects.length > MAX_SUBJECTS || !subjects.every(isId))
    throw invalidInput('The item people are not valid.');
  const labels = Object.entries(asRecord(f.labels) ?? {});
  const okLabels =
    labels.length <= MAX_LABELS &&
    labels.every(([k, v]) => isId(k) && typeof v === 'string' && v.length <= MAX_LABEL);
  if (!okLabels) throw invalidInput('The item labels are not valid.');
  return f;
}

export function parseItem(raw: unknown): ItemDoc {
  const r = asRecord(raw);
  const ok =
    r !== undefined &&
    (CHECK_IDS as readonly unknown[]).includes(r['kind']) &&
    typeof r['targetPath'] === 'string' &&
    typeof r['createdAt'] === 'string' &&
    typeof r['lastSeenAt'] === 'string' &&
    (r['status'] === 'open' || r['status'] === 'resolved') &&
    CATEGORIES.includes(r['category'] as string) &&
    Array.isArray(r['subjectIds']) &&
    asRecord(r['labels']) !== undefined;
  if (!ok) throw recordInvalid('attention item');
  return structuredClone(r) as unknown as ItemDoc;
}

export interface MetaDoc {
  readonly count: number;
  readonly capped: boolean;
}

export function parseMeta(raw: unknown): MetaDoc {
  const r = asRecord(raw);
  if (r === undefined) return { count: 0, capped: false };
  if (typeof r['count'] !== 'number' || !Number.isSafeInteger(r['count']) || r['count'] < 0)
    throw recordInvalid('attention count');
  return { count: r['count'], capped: r['capped'] === true };
}

export const isFull = (m: MetaDoc): boolean => m.count >= MAX_OPEN_PER_UNIT;
