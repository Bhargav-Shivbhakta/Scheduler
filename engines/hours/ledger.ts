import { invalidInput, ledgerInvalid } from './errors';
import { isId, parseSlotPath } from './paths';
import {
  MAX_ENTRIES,
  MAX_ENTRY_MINUTES,
  MAX_UNITS_PER_WEEK,
  type Approval,
  type LedgerDoc,
  type LedgerEntry,
} from './types';

const DOC_KEYS = ['allocatedByUnit', 'workMinutes', 'entries', 'version'];
const DOC_OPTIONAL = ['adminSetAt', 'overSoftLimit'];
const ENTRY_KEYS = ['slotPath', 'unitId', 'minutes'];
const APPROVAL_KEYS = ['reducedByMinutes', 'priorMinutes', 'approvedAt'];

/** An object with exactly the required keys plus any of the optional ones, nothing else. */
function plain(
  value: unknown,
  keys: readonly string[],
  what: string,
  optional: readonly string[] = [],
): Record<string, unknown> {
  const ok =
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    keys.every((k) => Object.hasOwn(value, k)) &&
    Object.keys(value).every((k) => keys.includes(k) || optional.includes(k));
  if (!ok) throw ledgerInvalid(`The ${what} is not shaped as expected.`);
  return value as Record<string, unknown>;
}

function whole(value: unknown, min: number, what: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min)
    throw ledgerInvalid(`The ${what} must be a whole number of at least ${min}.`);
  return value;
}

function parseAllocations(raw: unknown): Record<string, number> {
  const map = raw as Record<string, unknown>;
  const isMap = typeof map === 'object' && map !== null && !Array.isArray(map);
  const units = isMap ? Object.entries(map) : [];
  if (!isMap || units.length > MAX_UNITS_PER_WEEK)
    throw ledgerInvalid('The allocations are not valid.');
  const out: Record<string, number> = {};
  for (const [unitId, minutes] of units) {
    if (!isId(unitId)) throw ledgerInvalid('An allocation names an invalid unit.');
    out[unitId] = whole(minutes, 0, 'allocation');
  }
  return out;
}

function parseApproval(raw: unknown): Approval {
  const a = plain(raw, APPROVAL_KEYS, 'approval record');
  return {
    reducedByMinutes: whole(a['reducedByMinutes'], 1, 'reduction'),
    priorMinutes: whole(a['priorMinutes'], 1, 'prior minutes'),
    approvedAt: whole(a['approvedAt'], 0, 'approval time'),
  };
}

function parseAdminSetAt(raw: unknown): Record<string, number> {
  const isMap = typeof raw === 'object' && raw !== null && !Array.isArray(raw);
  const units = isMap ? Object.entries(raw) : [];
  if (!isMap || units.length > MAX_UNITS_PER_WEEK)
    throw ledgerInvalid('The admin change times are not valid.');
  const out: Record<string, number> = {};
  for (const [unitId, at] of units) {
    if (!isId(unitId)) throw ledgerInvalid('An admin change names an invalid unit.');
    out[unitId] = whole(at, 0, 'admin change time');
  }
  return out;
}

function parseEntry(raw: unknown, orgId: string): LedgerEntry {
  const e = plain(raw, ENTRY_KEYS, 'ledger entry', ['approval']);
  const slot = typeof e['slotPath'] === 'string' ? e['slotPath'] : '';
  const unitId = e['unitId'];
  let ref: { orgId: string; unitId: string } | undefined;
  try {
    ref = parseSlotPath(slot);
  } catch {
    ref = undefined;
  }
  if (!ref || ref.orgId !== orgId || ref.unitId !== unitId)
    throw ledgerInvalid('A ledger entry does not match its slot path.');
  const minutes = whole(e['minutes'], 1, 'entry minutes');
  if (minutes > MAX_ENTRY_MINUTES) throw ledgerInvalid('An entry is too long.');
  const base = { slotPath: slot, unitId: ref.unitId, minutes };
  return Object.hasOwn(e, 'approval') ? { ...base, approval: parseApproval(e['approval']) } : base;
}

/**
 * Validates a ledger document (stored or about to be written) and returns a clean copy. Nothing
 * is defaulted: a wrong shape, a duplicate slot, an entry outside the organization or a
 * `workMinutes` that is not the sum of the entries throws LEDGER_INVALID (R-HRS-016).
 */
export function parseLedger(raw: unknown, orgId: string): LedgerDoc {
  const doc = plain(raw, DOC_KEYS, 'ledger', DOC_OPTIONAL);
  const list = doc['entries'];
  if (!Array.isArray(list) || list.length > MAX_ENTRIES)
    throw ledgerInvalid('The ledger entries are not valid.');
  const entries = list.map((e: unknown) => parseEntry(e, orgId));
  if (new Set(entries.map((e) => e.slotPath)).size !== entries.length)
    throw ledgerInvalid('The ledger lists a slot twice.');
  const workMinutes = whole(doc['workMinutes'], 0, 'work minutes');
  if (workMinutes !== entries.reduce((sum, e) => sum + e.minutes, 0))
    throw ledgerInvalid('The work minutes are not the sum of the entries.');
  if (Object.hasOwn(doc, 'overSoftLimit') && doc['overSoftLimit'] !== true)
    throw ledgerInvalid('The over-limit flag is not valid.');
  return {
    allocatedByUnit: parseAllocations(doc['allocatedByUnit']),
    workMinutes,
    entries,
    version: whole(doc['version'], 1, 'version'),
    ...(Object.hasOwn(doc, 'adminSetAt') ? { adminSetAt: parseAdminSetAt(doc['adminSetAt']) } : {}),
    ...(Object.hasOwn(doc, 'overSoftLimit') ? { overSoftLimit: true as const } : {}),
  };
}

export const findEntry = (doc: LedgerDoc, slotPath: string): LedgerEntry | undefined =>
  doc.entries.find((e) => e.slotPath === slotPath);

const bump = (doc: LedgerDoc, entries: readonly LedgerEntry[]): LedgerDoc => ({
  ...doc,
  entries,
  workMinutes: entries.reduce((sum, e) => sum + e.minutes, 0),
});

export function withEntry(doc: LedgerDoc, entry: LedgerEntry): LedgerDoc {
  if (doc.entries.length >= MAX_ENTRIES)
    throw invalidInput('This week already has too many entries.');
  return bump(doc, [...doc.entries, entry]);
}

export const withoutEntry = (doc: LedgerDoc, slotPath: string): LedgerDoc =>
  bump(
    doc,
    doc.entries.filter((e) => e.slotPath !== slotPath),
  );

export const withEntryMinutes = (doc: LedgerDoc, slotPath: string, minutes: number): LedgerDoc =>
  bump(
    doc,
    doc.entries.map((e) => (e.slotPath === slotPath ? { ...e, minutes } : e)),
  );

export function withAllocation(doc: LedgerDoc, unitId: string, minutes: number): LedgerDoc {
  const allocatedByUnit = { ...doc.allocatedByUnit, [unitId]: minutes };
  if (Object.keys(allocatedByUnit).length > MAX_UNITS_PER_WEEK)
    throw invalidInput('This week already has too many allocations.');
  return { ...doc, allocatedByUnit };
}

/** Notes that a unit admin set this unit's allocation at `at` (epoch ms); see R-HRS-049. */
export const withAdminSet = (doc: LedgerDoc, unitId: string, at: number): LedgerDoc => ({
  ...doc,
  adminSetAt: { ...doc.adminSetAt, [unitId]: at },
});

export const withOverSoftLimit = (doc: LedgerDoc): LedgerDoc => ({ ...doc, overSoftLimit: true });

/**
 * Carries a released approval's reduction over to the approvals that remain: those made after it
 * (`later`) have their prior value raised by `by`, and `owed` (the part of the reduction that
 * could not be restored) is added to the reduction of the approval on `owedTo`.
 */
export const withCarry = (
  doc: LedgerDoc,
  c: { later: readonly string[]; by: number; owedTo: string | undefined; owed: number },
): LedgerDoc => ({
  ...doc,
  entries: doc.entries.map((e) => {
    if (e.approval === undefined) return e;
    const priorMinutes = e.approval.priorMinutes + (c.later.includes(e.slotPath) ? c.by : 0);
    const reducedByMinutes = e.approval.reducedByMinutes + (e.slotPath === c.owedTo ? c.owed : 0);
    return { ...e, approval: { ...e.approval, priorMinutes, reducedByMinutes } };
  }),
});
