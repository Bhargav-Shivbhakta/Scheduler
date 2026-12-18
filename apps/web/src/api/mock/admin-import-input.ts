import type { Input } from '../types';
import { fail } from './admin-guard';

const KINDS = ['schedule', 'enrollment', 'roster'];
const COURSE = [
  'subject',
  'catalog',
  'classNbr',
  'section',
  'component',
  'facultyId',
  'instructorEmail',
  'instructorName',
  'pattern',
  'timeStart',
  'timeEnd',
  'room',
  'enrollment',
  'mode',
];
const FIELDS: Readonly<Record<string, readonly string[]>> = {
  schedule: COURSE,
  enrollment: COURSE,
  roster: ['displayName', 'email', 'classNbr', 'section', 'pattern', 'timeStart', 'timeEnd'],
};

/** The server's checks on a start, in its order: kind, term, files, then each column choice (`start-input.ts`). */
export function checkStart(i: Input<'imports.start'>): void {
  if (typeof i.unitPath !== 'string') fail('INVALID_INPUT');
  if (!KINDS.includes(i.kind) || typeof i.fileRef !== 'string') fail('INVALID_INPUT');
  if (typeof i.termId !== 'string' || i.termId === '') fail('INVALID_INPUT');
  if (i.hostsFileRef !== undefined && (i.kind === 'roster' || typeof i.hostsFileRef !== 'string'))
    fail('INVALID_INPUT');
  if (i.mapping === undefined) return;
  if (typeof i.mapping !== 'object' || i.mapping === null) return fail('INVALID_INPUT');
  const entries = Object.entries(i.mapping);
  const valid = FIELDS[i.kind] ?? [];
  if (entries.length > 80) fail('INVALID_INPUT');
  for (const [letters, field] of entries)
    if (!/^[A-Z]{1,3}$/.test(letters) || !valid.includes(field)) fail('INVALID_INPUT');
}

const SIMPLE_FIXES = ['mark_no_events', 'confirm_in_person', 'skip_row', 'accept'];

/** The fix object the server takes: a type, and for two types what they need (`fix.ts`). */
export function checkFix(f: Input<'imports.fix'>['fix'], kind: string): void {
  if (typeof f !== 'object' || f === null) return fail('INVALID_INPUT');
  const type: string = f.type;
  if (f.type === 'map_column') {
    const ok = /^[A-Z]{1,3}$/.test(f.column) && (FIELDS[kind] ?? []).includes(f.field);
    if (!ok) fail('INVALID_INPUT');
  } else if (f.type === 'assign_instructor') {
    if (typeof f.email !== 'string' || !f.email.includes('@')) fail('INVALID_INPUT');
  } else if (!SIMPLE_FIXES.includes(type)) fail('INVALID_INPUT');
}
