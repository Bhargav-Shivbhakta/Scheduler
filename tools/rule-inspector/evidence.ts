import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHASE_START } from './config';
import { idsIn } from './scan';
import type { TagRef } from './types';

const DATED = /^(\d{4}-\d{2}-\d{2})-.*\.md$/;

/** Rule IDs cited by dated files in docs/verification/ within the current phase (manual checks). */
export function manualEvidence(root: string, phaseStart = PHASE_START): TagRef[] {
  const dir = join(root, 'docs', 'verification');
  if (!existsSync(dir)) return [];
  const refs: TagRef[] = [];
  for (const name of readdirSync(dir).sort()) {
    const date = DATED.exec(name)?.[1];
    if (date === undefined || date < phaseStart) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    for (const id of new Set(idsIn(text)))
      refs.push({ id, file: `docs/verification/${name}`, line: 0 });
  }
  return refs;
}
