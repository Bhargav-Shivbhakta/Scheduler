import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHASE_START } from './config';
import type { TagRef } from './types';

const PASS_LINE = /^\s*(?:[-*]\s+)?(R-[A-Z0-9]+-\d{3})\s*:\s*PASS\b/;
const DATED = /^(\d{4}-\d{2}-\d{2})-.*\.md$/;

/**
 * Rule IDs with an explicit `R-XXX-NNN: PASS` line in a dated file in docs/verification/ within
 * the current phase. A mere mention of an ID is not evidence.
 */
export function manualEvidence(root: string, phaseStart = PHASE_START): TagRef[] {
  const dir = join(root, 'docs', 'verification');
  if (!existsSync(dir)) return [];
  const refs: TagRef[] = [];
  for (const name of readdirSync(dir).sort()) {
    const date = DATED.exec(name)?.[1];
    if (date === undefined || date < phaseStart) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    text.split('\n').forEach((line, i) => {
      const id = PASS_LINE.exec(line)?.[1];
      if (id) refs.push({ id, file: `docs/verification/${name}`, line: i + 1 });
    });
  }
  return refs;
}
