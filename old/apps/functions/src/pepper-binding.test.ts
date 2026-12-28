import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildGraph,
  FUNCTION_DIR,
  functionBlocks,
  reaches,
  REPO_DIRS,
  unboundGrantors,
} from './pepper-graph';

const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
const text = (f: string) => readFileSync(`${__dirname}/${f}`, 'utf8');

it('[R-ACC-023] the pepper is never bound globally', () => {
  expect(files).not.toContain('global-options.ts');
  expect(files.filter((f) => text(f).includes('setGlobalOptions'))).toEqual([]);
});

it('[R-ACC-023] every function that can reach the owner check binds the pepper through withOwnerPepper (found from the code)', () => {
  expect(functionBlocks().length).toBeGreaterThan(40);
  // The graph must see the known granting functions, or it is not looking.
  const graph = buildGraph();
  const reaching = functionBlocks().filter((b) => reaches(graph, b.ids, 'requireNotOwnerRole'));
  for (const must of ['adminsAppoint', 'orgAdminsGrant', 'importsCommit', 'importsReinstate'])
    expect(
      reaching.some((b) => b.text.includes(must)),
      must,
    ).toBe(true);
  expect(unboundGrantors(REPO_DIRS, FUNCTION_DIR)).toEqual([]);
});

/** A tiny project: one engine function that reaches the owner check and one function that uses it. */
function fixture(options: string): { engine: string; fns: string } {
  const root = mkdtempSync(join(tmpdir(), 'pepper-'));
  const engine = join(root, 'engine');
  const fns = join(root, 'fns');
  mkdirSync(engine);
  mkdirSync(fns);
  writeFileSync(
    join(engine, 'engine.ts'),
    'export function requireNotOwnerRole() {}\nexport function grantEverything() {\n  requireNotOwnerRole();\n}\n',
  );
  writeFileSync(
    join(fns, 'fn.ts'),
    `const grant = withOwnerPepper({ enforceAppCheck: true });\nexport const imports = {\n  commit: onCall(${options}, (req) => grantEverything(req)),\n};\n`,
  );
  return { engine, fns };
}

it('[R-ACC-023] the checker fails on a fixture with the binding removed, and passes with it', () => {
  const ok = fixture('grant.options');
  expect(unboundGrantors([ok.engine, ok.fns], ok.fns)).toEqual([]);
  const removed = fixture('{ enforceAppCheck: true }');
  expect(unboundGrantors([removed.engine, removed.fns], removed.fns)).toHaveLength(1);
  // A name that only contains the carrier's name is not the carrier.
  const lookalike = fixture('notgrant.options');
  expect(unboundGrantors([lookalike.engine, lookalike.fns], lookalike.fns)).toHaveLength(1);
});

it('[R-ACC-023] the import callables that write people and the sweep bind the pepper', () => {
  const t = text('import-callables.ts');
  expect(t).toMatch(/commit: onCall\(grant\.options/);
  expect(t).toMatch(/reinstate: onCall\(grant\.options/);
  expect(t).toMatch(/importSweep = onSchedule\(sweep\.options/);
});
