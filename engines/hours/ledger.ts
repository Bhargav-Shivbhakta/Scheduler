import { invalidInput, ledgerInvalid } from './errors';
import { isId, parseSlotPath } from './paths';
import {
  MAX_ENTRIES,
  MAX_ENTRY_MINUTES,
  MAX_UNITS_PER_WEEK,
  type LedgerDoc,
  type LedgerEntry,
} from './types';

const DOC_KEYS = ['allocatedByUnit', 'workMinutes', 'entries', 'version'];
const ENTRY_KEYS = ['slotPath', 'unitId', 'minutes'];
const ENTRY_KEYS_PRIOR = [...ENTRY_KEYS, 'priorMinutes'];

function plain(value: unknown, keys: readonly string[], what: string): Record<string, unknown> {
  const ok =
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k));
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

function parseEntry(raw: unknown, orgId: string): LedgerEntry {
  const hasPrior = typeof raw === 'object' && raw !== null && Object.hasOwn(raw, 'priorMinutes');
  const e = plain(raw, hasPrior ? ENTRY_KEYS_PRIOR : ENTRY_KEYS, 'ledger entry');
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
  if (!hasPrior) return { slotPath: slot, unitId: ref.unitId, minutes };
  return {
    slotPath: slot,
    unitId: ref.unitId,
    minutes,
    priorMinutes: whole(e['priorMinutes'], 0, 'prior minutes'),
  };
}

/**
 * Validates a ledger document (stored or about to be written) and returns a clean copy. Nothing
 * is defaulted: a wrong shape, a duplicate slot, an entry outside the organization or a
 * `workMinutes` that is not the sum of the entries throws LEDGER_INVALID (R-HRS-016).
 */
export function parseLedger(raw: unknown, orgId: string): LedgerDoc {
  const doc = plain(raw, DOC_KEYS, 'ledger');
  const list = doc['entries'];
  if (!Array.isArray(list) || list.length > MAX_ENTRIES)
    throw ledgerInvalid('The ledger entries are not valid.');
  const entries = list.map((e: unknown) => parseEntry(e, orgId));
  if (new Set(entries.map((e) => e.slotPath)).size !== entries.length)
    throw ledgerInvalid('The ledger lists a slot twice.');
  const workMinutes = whole(doc['workMinutes'], 0, 'work minutes');
  if (workMinutes !== entries.reduce((sum, e) => sum + e.minutes, 0))
    throw ledgerInvalid('The work minutes are not the sum of the entries.');
  return {
    allocatedByUnit: parseAllocations(doc['allocatedByUnit']),
    workMinutes,
    entries,
    version: whole(doc['version'], 1, 'version'),
  };
}

export const findEntry = (doc: LedgerDoc, slotPath: string): LedgerEntry | undefined =>
  doc.entries.find((e) => e.slotPath === slotPath);

const bump = (doc: LedgerDoc, entries: readonly LedgerEntry[]): LedgerDoc => ({
  allocatedByUnit: doc.allocatedByUnit,
  entries,
  workMinutes: entries.reduce((sum, e) => sum + e.minutes, 0),
  version: doc.version,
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
