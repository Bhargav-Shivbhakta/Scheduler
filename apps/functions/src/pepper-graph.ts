import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A small call graph over the source files, used by the pepper-binding test. Nodes are top-level
 * function and constant names (and object keys that alias them); an edge means "the body mentions
 * the name". It is a conservative over-approximation: a function that can reach the owner check
 * through any chain of names is reported.
 */
const ROOT = join(__dirname, '../../..');
export const REPO_DIRS = ['engines', 'packs', 'apps/functions/src'].map((d) => join(ROOT, d));
export const FUNCTION_DIR = join(ROOT, 'apps/functions/src');

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (['node_modules', 'dist', '.tsbuild'].includes(name)) continue;
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.ts$/.test(name) && !/\.(test|fakes)\.ts$/.test(name) && !name.endsWith('.d.ts'))
      out.push(path);
  }
  return out;
}

/** The text from `from` to the next top-level declaration (a column-0 keyword). */
function body(text: string, from: number): string {
  const rest = text.slice(from + 1);
  const next = rest.search(/^(?:export |async |function |const |interface |type |class |\/\*\*)/m);
  return next < 0 ? rest : rest.slice(0, next);
}

export type Graph = Map<string, Set<string>>;

export function buildGraph(dirs: readonly string[] = REPO_DIRS): Graph {
  const bodies = new Map<string, string>();
  const homes = new Map<string, Set<string>>();
  let current = '';
  const add = (name: string, text: string) => {
    bodies.set(name, `${bodies.get(name) ?? ''}\n${text}`);
    homes.set(name, (homes.get(name) ?? new Set<string>()).add(current));
  };
  for (const dir of dirs)
    for (const file of files(dir)) {
      const text = readFileSync(file, 'utf8');
      current = file;
      for (const m of text.matchAll(/^(?:export )?(?:async )?function (\w+)/gm))
        add(m[1] as string, body(text, m.index));
      for (const m of text.matchAll(
        /^(?:export )?const (\w+)\b[^=\n]*=\s*(?:async\s*)?(?:\([^)]*\)\s*(?::[^=]+)?=>|\w+\()/gm,
      ))
        add(m[1] as string, body(text, m.index));
      // Lists of steps and tables are named in UPPER_CASE: `const STEPS = [peopleStep, ...]`.
      for (const m of text.matchAll(/^(?:export )?const ([A-Z][A-Z0-9_]+)\b[^=\n]*=/gm))
        add(m[1] as string, body(text, m.index));
      // `key: identifier` aliases (a port object that names a function under another key).
      for (const m of text.matchAll(/^\s+(\w+):\s*(\w+),?\s*$/gm))
        add(m[1] as string, m[2] as string);
    }
  // A very short name would join unrelated code; a name defined in two files is kept (both bodies are merged).
  for (const [name] of homes) if (name.length < 6) bodies.delete(name);
  bodies.set('requireNotOwnerRole', bodies.get('requireNotOwnerRole') ?? '');
  const graph: Graph = new Map();
  for (const [name, text] of bodies) {
    const used = new Set<string>();
    for (const w of text.matchAll(/\b[A-Za-z_]\w*\b/g))
      if (bodies.has(w[0]) && w[0] !== name) used.add(w[0]);
    graph.set(name, used);
  }
  return graph;
}

/** True when `from` reaches `target` through the graph. */
export function reaches(graph: Graph, from: Iterable<string>, target: string): boolean {
  const seen = new Set<string>();
  const stack = [...from];
  while (stack.length > 0) {
    const n = stack.pop() as string;
    if (n === target) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const next of graph.get(n) ?? []) stack.push(next);
  }
  return false;
}

/** Every `onCall(`, `onSchedule(`, `beforeUser...(` and `beforeEmailSent(` block with its identifiers. */
export function functionBlocks(
  dir: string = FUNCTION_DIR,
): { file: string; head: string; text: string; ids: string[] }[] {
  const out: { file: string; head: string; text: string; ids: string[] }[] = [];
  for (const file of files(dir)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\b(onCall|onSchedule|beforeUserSignedIn|beforeEmailSent)\(/g)) {
      let depth = 0;
      let end = m.index + m[0].length - 1;
      for (; end < text.length; end++) {
        if (text[end] === '(') depth++;
        if (text[end] === ')' && --depth === 0) break;
      }
      const block = text.slice(m.index, end + 1);
      out.push({
        file,
        head:
          text
            .slice(Math.max(0, m.index - 60), m.index)
            .split('\n')
            .at(-1) ?? '',
        text: block,
        ids: [...new Set(block.match(/\b[A-Za-z_]\w*\b/g) ?? [])],
      });
    }
  }
  return out;
}

/**
 * The functions that can reach `sink` and do not bind the pepper. A function binds it when its
 * options are `<name>.options` of a `const <name> = withOwnerPepper(...)`, matched as whole
 * identifiers (not as a substring), or call `withOwnerPepper(` in place.
 */
export function unboundGrantors(
  dirs: readonly string[],
  functionDir: string,
  sink = 'requireNotOwnerRole',
): string[] {
  const graph = buildGraph(dirs);
  const carriers = new Set<string>();
  for (const file of files(functionDir))
    for (const m of readFileSync(file, 'utf8').matchAll(/const (\w+)\s*=\s*withOwnerPepper\(/g))
      carriers.add(m[1] as string);
  const bound = (text: string): boolean =>
    /\bwithOwnerPepper\(/.test(text) ||
    [...carriers].some((c) => new RegExp(`\\b${c}\\.options\\b`).test(text));
  return functionBlocks(functionDir)
    .filter((b) => reaches(graph, b.ids, sink) && !bound(b.text))
    .map((b) => `${b.file}: ${b.head.trim()}`);
}
