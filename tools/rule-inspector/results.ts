import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { idsIn } from './scan';
import type { TestResult } from './types';

type Json = Record<string, unknown>;
type Outcome = TestResult['status'];

const asList = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);
const rel = (root: string, p: string): string =>
  (isAbsolute(p) ? relative(root, p) : p).split('\\').join('/');

function vitestOutcome(status: unknown): Outcome {
  if (status === 'passed') return 'passed';
  return status === 'failed' ? 'failed' : 'skipped';
}

function fromVitest(report: Json, root: string): TestResult[] {
  const out: TestResult[] = [];
  for (const file of asList(report['testResults'])) {
    for (const t of asList(file['assertionResults'])) {
      for (const id of idsIn(String(t['fullName'] ?? ''))) {
        out.push({ file: rel(root, String(file['name'])), id, status: vitestOutcome(t['status']) });
      }
    }
  }
  return out;
}

function playwrightOutcome(status: unknown): Outcome {
  if (status === 'skipped') return 'skipped';
  return status === 'expected' || status === 'flaky' ? 'passed' : 'failed';
}

function walkSuite(suite: Json, titles: string[], base: string, root: string): TestResult[] {
  const names = suite['title'] && !suite['file'] ? [...titles, String(suite['title'])] : titles;
  const out: TestResult[] = [];
  for (const spec of asList(suite['specs'])) {
    const full = [...names, String(spec['title'] ?? '')].join(' ');
    const file = rel(root, join(base, String(spec['file'] ?? suite['file'] ?? '')));
    for (const t of asList(spec['tests'])) {
      for (const id of idsIn(full)) {
        out.push({ file, id, status: playwrightOutcome(t['status']) });
      }
    }
  }
  for (const child of asList(suite['suites'])) out.push(...walkSuite(child, names, base, root));
  return out;
}

function fromPlaywright(report: Json, root: string): TestResult[] {
  const config = (report['config'] ?? {}) as Json;
  const base = String(config['rootDir'] ?? root);
  return asList(report['suites']).flatMap((s) => walkSuite(s, [], base, root));
}

/** Worst outcome wins: failed, then skipped, then passed. */
export function aggregate(results: readonly TestResult[]): TestResult[] {
  const rank: Record<Outcome, number> = { passed: 0, skipped: 1, failed: 2 };
  const best = new Map<string, TestResult>();
  for (const r of results) {
    const key = `${r.file}\0${r.id}`;
    const prev = best.get(key);
    if (!prev || rank[r.status] > rank[prev.status]) best.set(key, r);
  }
  return [...best.values()];
}

export function parseResults(report: unknown, root: string): TestResult[] {
  const json = report as Json;
  if (Array.isArray(json['testResults'])) return fromVitest(json, root);
  if (Array.isArray(json['suites'])) return fromPlaywright(json, root);
  throw new Error('Unrecognised test report format (expected a vitest or Playwright JSON report)');
}

export function loadResults(paths: readonly string[], root: string): TestResult[] {
  const all = paths.flatMap((p) => parseResults(JSON.parse(readFileSync(p, 'utf8')), root));
  return aggregate(all);
}
