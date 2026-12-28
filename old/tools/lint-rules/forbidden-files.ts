import type { RepoFile, Violation } from './types';

const SPREADSHEET = /\.(xlsx|xls|xlsm|xlsb|ods|numbers)$/i;
const DELIMITED = /\.(csv|tsv)$/i;
const FONT_EXT = /\.(otf|ttf|woff2?)$/i;
const APPLE_FONT_PREFIX = /^(SF-Pro|SFNS|SF-Mono)/i;
const APPLE_FONT_ANYWHERE = /sf-?pro|sf-?mono|sfns|san[-_ ]?francisco/i;
const SF_FONT_FILE = /^SF/;
const KEY_NAMES = /(\.pem|\.key|\.p12|\.pfx|\.jks|\.keystore)$|^id_(rsa|dsa|ecdsa|ed25519)$/i;
const SERVICE_ACCOUNT_NAME = /^service-?account.*\.json$|-firebase-adminsdk-.*\.json$/i;
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const SERVICE_ACCOUNT_BODY = /"type"\s*:\s*"service_account"/;

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function isAppleFont(name: string): boolean {
  if (APPLE_FONT_PREFIX.test(name)) return true;
  return FONT_EXT.test(name) && (SF_FONT_FILE.test(name) || APPLE_FONT_ANYWHERE.test(name));
}

function nameProblem(path: string): string | null {
  const name = baseName(path);
  if (SPREADSHEET.test(name)) return 'spreadsheets are never committed (real exports are private)';
  if (DELIMITED.test(name) && !path.startsWith('tools/testdata/')) {
    return 'CSV and TSV files are only allowed in tools/testdata (generated data)';
  }
  if (isAppleFont(name)) return 'San Francisco font files must not be bundled or served';
  if (KEY_NAMES.test(name)) return 'private key / certificate files are never committed';
  if (SERVICE_ACCOUNT_NAME.test(name)) return 'service-account files are never committed';
  return null;
}

function contentProblem(text: string): string | null {
  if (PRIVATE_KEY_BLOCK.test(text)) return 'file contains a private key block';
  if (SERVICE_ACCOUNT_BODY.test(text)) return 'file looks like a service-account JSON';
  return null;
}

// @rule R-SEC-034
// @rule R-UX-020
export function findForbiddenFiles(file: RepoFile): Violation[] {
  const reason = nameProblem(file.path) ?? (file.text === null ? null : contentProblem(file.text));
  return reason === null ? [] : [{ check: 'forbidden-files', file: file.path, message: reason }];
}
