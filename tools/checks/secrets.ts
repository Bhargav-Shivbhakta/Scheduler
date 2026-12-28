import type { RepoFile, Violation } from './types';

const FILES: readonly (readonly [RegExp, string])[] = [
  [/(^|\/)\.env(\.(?!example$)[^/]*)?$/, 'settings with secrets'],
  [/\.(pem|key|p12|pfx|jks)$/i, 'a key file'],
  [/(^|\/)(service-?account|credentials|secrets?)[^/]*\.(json|ya?ml)$/i, 'a key file'],
  [/\.(dump|bak|sqlite3?|pgdump)$/i, 'a copy of a database'],
  [/\.(xlsx?|xlsm|ods|csv|tsv)(\.[a-z]+)?$/i, 'a list. Only invented test data in tools/testdata'],
];
const WORDS: readonly (readonly [RegExp, string])[] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{20,}/, 'a GitHub key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an Amazon key'],
  [/\bAIza[0-9A-Za-z_-]{35}/, 'a Google key'],
  [/\b(sk|rk)_(live|test)_[0-9A-Za-z]{16,}/, 'a payment key'],
  [/\bre_[0-9A-Za-z]{8,}_[0-9A-Za-z]{16,}/, 'an email key'],
  [/\bpostgres(ql)?:\/\/[^\s:/@]+:(?!(test|password|\$)\b)[^\s@]+@(?!localhost|127\.0\.0\.1)/i, 'a database address with its password'],
];
/** A real university address. Invented people use demo.edu or example.edu. */
const REAL_MAIL = /[A-Za-z0-9._%+-]+@(?:[a-z0-9-]+\.)*(?!demo\.edu|example\.edu)[a-z0-9-]+\.edu\b/i;

const mail = (line: string): boolean => REAL_MAIL.test(line.replace(/[A-Za-z0-9._%+-]+@(?:[a-z0-9-]+\.)*(?:demo|example)\.edu\b/gi, ''));

export function findSecrets(file: RepoFile): Violation[] {
  const hit = FILES.find(([pattern]) => pattern.test(file.path));
  if (hit && !file.path.startsWith('tools/testdata/')) return [{ check: 'secrets', file: file.path, line: 1, message: `looks like ${hit[1]}` }];
  if (file.text === null) return [];
  return file.text.split('\n').flatMap((line, i) => {
    const what = WORDS.find(([pattern]) => pattern.test(line))?.[1] ?? (mail(line) ? 'a real university email address. Use demo.edu' : null);
    return what ? [{ check: 'secrets', file: file.path, line: i + 1, message: `looks like ${what}` }] : [];
  });
}
