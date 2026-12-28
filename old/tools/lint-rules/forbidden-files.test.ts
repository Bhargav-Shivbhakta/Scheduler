import { describe, expect, it } from 'vitest';
import { findForbiddenFiles } from './forbidden-files';

const check = (path: string, text: string | null = '') => findForbiddenFiles({ path, text });
const armor = (kind: string) => ['-----BEGIN ', kind, ' PRIVATE KEY-----'].join('');

describe('forbidden files', () => {
  it('[R-SEC-034] rejects spreadsheets anywhere', () => {
    expect(check('docs/roster.xlsx', null)).toHaveLength(1);
    expect(check('a/b/old.XLS', null)).toHaveLength(1);
  });

  it('[R-SEC-034] allows CSV only under tools/testdata', () => {
    expect(check('tools/testdata/people.csv')).toEqual([]);
    expect(check('docs/export.csv')).toHaveLength(1);
  });

  it('[R-SEC-034] rejects private keys and service-account files by name', () => {
    expect(check('infra/server.pem', null)).toHaveLength(1);
    expect(check('id_rsa', null)).toHaveLength(1);
    expect(check('config/service-account.json')).toHaveLength(1);
    expect(check('x/proj-firebase-adminsdk-abc.json')).toHaveLength(1);
  });

  it('[R-SEC-034] rejects private key blocks and service-account bodies by content', () => {
    expect(check('notes.txt', `x\n${armor('RSA')}\ny`)).toHaveLength(1);
    expect(check('conf.json', `{ "type": "${'service_' + 'account'}" }`)).toHaveLength(1);
    expect(check('notes.txt', 'a public key block is fine')).toEqual([]);
  });

  it('[R-UX-020] rejects San Francisco font files', () => {
    expect(check('assets/SF-Pro-Text.woff2', null)).toHaveLength(1);
    expect(check('assets/SFNS.ttf', null)).toHaveLength(1);
    expect(check('assets/SF-Mono-Regular.otf', null)).toHaveLength(1);
    expect(check('assets/SFCompact.woff', null)).toHaveLength(1);
  });

  it('[R-UX-020] allows other fonts and non-font files starting with SF', () => {
    expect(check('assets/Inter.woff2', null)).toEqual([]);
    expect(check('src/SFlow.ts')).toEqual([]);
  });
});

describe('forbidden files, more formats', () => {
  it('[R-SEC-034] rejects the other spreadsheet formats and TSV outside tools/testdata', () => {
    for (const name of ['a.xlsm', 'a.xlsb', 'a.ods', 'a.numbers', 'a.XLSM']) {
      expect(check(`docs/${name}`, null), name).toHaveLength(1);
    }
    expect(check('docs/export.tsv')).toHaveLength(1);
    expect(check('tools/testdata/people.tsv')).toEqual([]);
  });

  it('[R-UX-020] rejects San Francisco fonts by name anywhere in the file name', () => {
    for (const name of [
      'my-sf-pro-display.woff2',
      'App_SanFrancisco.ttf',
      'x-sfns-text.otf',
      'San-Francisco.woff',
    ]) {
      expect(check(`assets/${name}`, null), name).toHaveLength(1);
    }
    expect(check('docs/san-francisco-map.png', null)).toEqual([]);
  });
});
