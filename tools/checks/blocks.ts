import { parse } from 'yaml';
import type { Violation } from './types';

type Row = { id: string; status: string; blocks?: number[] };

/** When a block is marked done, every rule of that block must be implemented. Otherwise a rule could wait forever without anyone noticing. */
export function findOpenRules(rulesYaml: string, statusJson: string): Violation[] {
  const done = Object.entries(JSON.parse(statusJson) as Record<string, string>).filter(([, s]) => s === 'done').map(([n]) => Number(n));
  return (parse(rulesYaml) as Row[])
    .filter((r) => r.status !== 'retired' && r.status !== 'implemented' && (r.blocks ?? []).length > 0 && (r.blocks ?? []).every((b) => done.includes(b)))
    .map((r) => ({ check: 'blocks', file: 'docs/rules/rules.yaml', line: 1, message: `${r.id} belongs to a finished block and has no proof yet` }));
}
