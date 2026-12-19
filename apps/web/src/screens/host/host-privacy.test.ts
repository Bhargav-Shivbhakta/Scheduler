import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { createClient } from '../../api/client';
import { toWire } from '../../api/http/map';
import type { Transport } from '../../api/transport';

const web = resolve(__dirname, '../../..');
const root = resolve(web, '../..');
const files = (dir: string, keep: (f: string) => boolean): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === 'node_modules' || n === 'dist') return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, keep) : keep(p) ? [p] : [];
  });
const hostFiles = files(
  join(web, 'src/screens/host'),
  (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'),
);
const read = (f: string) => readFileSync(f, 'utf8');

it('[R-UX-065] the walk-in request is built from four values and nothing else, whatever is passed in', async () => {
  const sent: unknown[] = [];
  const transport: Transport = {
    call: (_n, input) => (sent.push(input), Promise.resolve({ substitutionPath: 'p' })),
  };
  const api = createClient({ transport });
  const extra = {
    eventPath: 'e',
    absentPersonId: 'a',
    walkInPersonId: 'w',
    redId: '123456789',
    note: 'x',
    attested: false,
  };
  await api.walkIn(extra as never);
  expect(sent[0]).toEqual({
    eventPath: 'e',
    absentPersonId: 'a',
    walkInPersonId: 'w',
    attested: true,
  });
  expect(Object.keys(toWire('attendance.requestSubstitute', extra) as object).sort()).toEqual([
    'absentPersonId',
    'attested',
    'eventPath',
    'walkInPersonId',
  ]);
});

it('[R-UX-065] the walk-in sheet has no ID field: one name search, radio choices and one tick box', () => {
  const sheet =
    read(join(web, 'src/screens/host/WalkInSheet.tsx')) +
    read(join(web, 'src/screens/host/WalkInSteps.tsx'));
  expect((sheet.match(/<TextField/g) ?? []).length).toBe(1);
  expect(sheet).not.toMatch(
    /<textarea|type="(number|tel|password|file)"|redid|red id|student id|id number/i,
  );
  expect([...sheet.matchAll(/<input[^>]*type="(\w+)"/g)].map((m) => m[1])).toEqual(['checkbox']);
});

it('[R-UX-073] no host screen writes to web storage, the address or the console', () => {
  for (const f of hostFiles) {
    const text = read(f);
    expect(text, f).not.toMatch(
      /localStorage|sessionStorage|indexedDB|document\.cookie|console\.|history\.(push|replace)State|location\.search/,
    );
  }
});

it('[R-UX-068] "after the exam started" is never counted, summed, sorted, filtered or kept per ISA, anywhere in apps or packs', () => {
  const dirs = ['apps', 'packs'].map((d) => join(root, d));
  const found = dirs.flatMap((d) =>
    files(d, (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.|\.fakes\./.test(f)),
  );
  const users = found.filter((f) => /afterStart|lateness|lateCount/.test(read(f)));
  expect(users.length).toBeGreaterThan(0);
  for (const f of users)
    for (const line of read(f)
      .split('\n')
      .filter((l) => /afterStart|lateness|lateCount/.test(l)))
      expect(line, `${f}: ${line}`).not.toMatch(
        /\.(filter|reduce|sort|some|every|length|size)\b|count|total|sum\(|groupBy|history/i,
      );
});

// `api/mock/trial.ts` (T2-017) holds generated tester addresses for the trial's allow-list screens.
it('[R-UX-079] no screenshot fixture or test data holds an @sdsu.edu address, and fixtures use generated names', () => {
  const all = [
    ...files(join(web, 'src'), (f) => /\.(ts|tsx|json)$/.test(f)),
    ...files(join(web, 'e2e'), (f) => f.endsWith('.ts')),
  ].filter(
    (f) =>
      /\/(screens\/host\/|api\/mock\/host-|e2e\/host-)/.test(f) &&
      !f.endsWith('host-privacy.test.ts'),
  );
  for (const f of all) expect(read(f), f).not.toMatch(/@sdsu\.edu/i);
  const seed = read(join(web, 'src/api/mock/host-state.ts'));
  expect(seed).toMatch(/Generated names only/);
  expect(seed).not.toMatch(/@/);
});

it('[R-UX-069] no host fixture shows no-show, absent, missed, failed, late or tardy as words', () => {
  const mock = files(join(web, 'src/api/mock'), (f) => /host-(state|seed)\.ts$/.test(f));
  for (const f of mock) {
    const strings = [...read(f).matchAll(/'([^'\n]{3,})'|"([^"\n]{3,})"|`([^`\n]{3,})`/g)].map(
      (m) => m[1] ?? m[2] ?? m[3] ?? '',
    );
    for (const s of strings.filter((x) => /\s/.test(x)))
      expect(s, f).not.toMatch(/\b(no-?show|absent|missed|failed|tardy|late)\b/i);
  }
});
