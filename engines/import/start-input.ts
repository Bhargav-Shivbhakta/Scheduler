import { isFieldOf } from './columns';
import { invalid } from './errors';
import { requireId } from './paths';
import { cleanTerm } from './preflight';
import type { TermInput } from './preflight';
import type { ImportKind, Mapping } from './types';
import { IMPORT_KINDS } from './types';

export interface StartInput {
  readonly unitPath: string;
  readonly kind: ImportKind;
  readonly fileRef: string;
  /** The faculty file (ID and email) for a schedule; matched in memory in this one request. */
  readonly hostsFileRef?: string;
  readonly termId: string;
  readonly term?: TermInput;
  readonly defaultGradingMinutesPerWeek?: number;
  readonly mapping?: Mapping;
}

const KEYS = [
  'unitPath',
  'kind',
  'fileRef',
  'hostsFileRef',
  'termId',
  'term',
  'defaultGradingMinutesPerWeek',
  'mapping',
];

/** One read of the input: a plain copy is validated, so a getter cannot change what is stored. */
/** A request after validation: the mapping is always present. */
export type CleanStart = StartInput & { readonly mapping: Mapping };

export function cleanInput(raw: unknown): CleanStart {
  const copy =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? ({ ...(raw as object) } as Record<string, unknown>)
      : null;
  if (copy === null || Object.keys(copy).some((k) => !KEYS.includes(k)))
    throw invalid('The request is not valid.');
  if (!IMPORT_KINDS.includes(copy['kind'] as ImportKind)) throw invalid('The kind is not valid.');
  const mapping =
    copy['mapping'] === undefined ? {} : cleanMapping(copy['kind'] as ImportKind, copy['mapping']);
  if (copy['hostsFileRef'] !== undefined && copy['kind'] === 'roster')
    throw invalid('A roster does not take a faculty file.');
  const term = cleanTerm(copy['term']);
  return {
    unitPath: copy['unitPath'] as string,
    kind: copy['kind'] as ImportKind,
    fileRef: copy['fileRef'] as string,
    ...(copy['hostsFileRef'] === undefined ? {} : { hostsFileRef: copy['hostsFileRef'] as string }),
    termId: requireId(copy['termId'], 'term'),
    ...(term === undefined ? {} : { term }),
    ...(copy['defaultGradingMinutesPerWeek'] === undefined
      ? {}
      : { defaultGradingMinutesPerWeek: copy['defaultGradingMinutesPerWeek'] as number }),
    mapping,
  };
}

export function cleanMapping(kind: ImportKind, raw: unknown): Mapping {
  const entries =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? Object.entries(raw) : null;
  const ok =
    entries !== null &&
    entries.length <= 80 &&
    entries.every(([k, v]) => /^[A-Z]{1,3}$/.test(k) && isFieldOf(kind, v));
  if (!ok) throw invalid('The column mapping is not valid.');
  return Object.fromEntries(entries) as Mapping;
}
