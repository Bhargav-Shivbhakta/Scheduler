import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadCatalog } from './catalog';
import { manualEvidence } from './evidence';
import { inspect } from './inspect';
import { renderReport } from './report';
import { loadResults } from './results';
import { scanRepo } from './scan';

interface Args {
  root: string;
  rules: string;
  results: string[];
  report: boolean;
  requireRun: boolean;
  failOnSkipped: boolean;
  allowNotRunGlob?: string;
}

function requireValue(argv: readonly string[], i: number, flag: string): string {
  const value = argv[i];
  if (value === undefined || value === '') throw new Error(`${flag} needs a value`);
  return value;
}

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    root: process.cwd(),
    rules: '',
    results: [],
    report: false,
    requireRun: false,
    failOnSkipped: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') args.root = resolve(argv[++i] ?? '.');
    else if (a === '--rules') args.rules = resolve(argv[++i] ?? '');
    else if (a === '--results') args.results.push(resolve(argv[++i] ?? ''));
    else if (a === '--report') args.report = true;
    else if (a === '--require-run') args.requireRun = true;
    else if (a === '--fail-on-skipped') args.failOnSkipped = true;
    else if (a === '--allow-not-run-glob') args.allowNotRunGlob = requireValue(argv, ++i, a);
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (args.rules === '') args.rules = join(args.root, 'docs', 'rules', 'rules.yaml');
  return args;
}

export function main(argv: readonly string[]): number {
  const args = parseArgs(argv);
  const rules = loadCatalog(args.rules);
  const { testTags, codeTags } = scanRepo(args.root);
  const results = loadResults(args.results, args.root);
  const manual = manualEvidence(args.root);
  const out = inspect({
    rules,
    testTags,
    codeTags,
    results,
    manual,
    requireRun: args.requireRun,
    failOnSkipped: args.failOnSkipped,
    ...(args.allowNotRunGlob === undefined ? {} : { allowNotRunGlob: args.allowNotRunGlob }),
  });
  for (const f of out.findings) console.error(`${f.level} [${f.check}] ${f.ruleId}: ${f.message}`);
  const errors = out.findings.filter((f) => f.level === 'error').length;
  if (args.report)
    writeFileSync(
      join(args.root, 'docs', 'rules', 'report.md'),
      renderReport(rules, out.tests, codeTags),
    );
  console.log(
    `rule-inspector: ${rules.length} rules, ${out.tests.length} tagged tests, ${errors} error(s)`,
  );
  return errors > 0 ? 1 : 0;
}

if (process.argv[1]?.endsWith('rule-inspector/cli.ts'))
  process.exitCode = main(process.argv.slice(2));
