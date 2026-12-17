import { describe, expect, it } from 'vitest';
import { buildColumns, columnLetter, isFieldOf, requiredFields } from './columns';
import { checkEmail } from './email';
import { fieldOf, normalize } from './headers';
import { findRefusal, isVisaValue, refusedHeader } from './refuse';
import { cleanId, isArranged, parseDays, parseMeetings, parseTime } from './values';

const rows = (...cells: string[][]) => cells.map((c, i) => ({ n: i + 2, cells: c }));

describe('banned headers (T-41, R-PRV-004)', () => {
  it.each([
    ['Visa Status', 'immigration'],
    ['Immigration', 'immigration'],
    ['Country of Citizenship', 'immigration'],
    ['Residency', 'immigration'],
    ['National Origin', 'immigration'],
    ['SEVIS ID', 'immigration'],
    ['I-20', 'immigration'],
    ['OPT/CPT', 'immigration'],
    ['International', 'immigration'],
    ['Work Authorization', 'immigration'],
    ['RedID', 'student_id'],
    ['Student ID', 'student_id'],
    ['ID', 'student_id'],
    ['Emplid', 'student_id'],
    ['GPA', 'grades'],
    ['Cumulative GPA', 'grades'],
    ['Final Grade', 'grades'],
    ['Date of Birth', 'demographic'],
    ['Age', 'demographic'],
    ['Gender', 'demographic'],
    ['Ethnicity', 'demographic'],
    ['Disability', 'demographic'],
    ['Accommodations', 'demographic'],
  ])('[R-PRV-004] roster header %s is refused as %s', (header, category) => {
    expect(refusedHeader('roster', header)).toBe(category);
    expect(refusedHeader('schedule', header)).toBe(category);
  });
  it.each(['Units', 'Class Level', 'Major', 'Standing'])(
    'roster header %s is an academic-record column; a schedule may have Units',
    (header) => {
      expect(refusedHeader('roster', header)).toBe('academic_record');
      expect(refusedHeader('schedule', header)).toBeNull();
    },
  );
  it.each(['Student Name', 'First Name', 'Last Name', 'Student Email', 'Student'])(
    'a schedule or enrollment file refuses the student column %s; a roster reads names',
    (header) => {
      expect(refusedHeader('schedule', header)).toBe('student_level');
      expect(refusedHeader('enrollment', header)).toBe('student_level');
    },
  );
  it('accepts the columns the real file shape uses', () => {
    for (const h of [
      'Subject',
      'Catalog',
      'Component',
      'Descr',
      'Faculty ID',
      'Facil ID',
      'Tot Enrl',
      'Class Nbr',
      'Section',
    ])
      expect(refusedHeader('schedule', h)).toBeNull();
    for (const h of ['Name', 'Email', 'Class Nbr', 'Student Name'])
      expect(refusedHeader('roster', h)).toBeNull();
  });
});

describe('banned values (T-41)', () => {
  it.each([
    'F-1',
    'f1',
    'J-1',
    'H-1B',
    'H1B',
    'M-1',
    'B-2',
    'TN',
    'OPT',
    'CPT',
    'STEM OPT',
    'F-1 visa',
    'Visa pending',
    'green card',
  ])('[R-PRV-004] the value %s looks like an immigration status', (v) =>
    expect(isVisaValue(v)).toBe(true),
  );
  it.each(['01', 'LEC', 'Smith', 'F', '10:30 AM', 'Fall', 'Tuesday'])('the value %s is fine', (v) =>
    expect(isVisaValue(v)).toBe(false),
  );
  const headers = ['Name', 'Email', 'Status'];
  const mapped = new Map<number, 'displayName' | 'email'>([
    [0, 'displayName'],
    [1, 'email'],
  ]);
  it('[R-PRV-004] a "Status" column holding F-1 rejects the whole file', () => {
    const r = rows(['A B', 'a@campus.test', 'Active'], ['C D', 'c@campus.test', 'F-1']);
    expect(findRefusal('roster', headers, r, mapped)).toBe('immigration');
  });
  it('does not scan identifier columns, where codes such as M1 are sections', () => {
    const r = rows(['A B', 'M1', 'Active']);
    expect(findRefusal('roster', headers, r, mapped)).toBeNull();
  });
  it('a banned header wins and an unmapped column is scanned too', () => {
    expect(findRefusal('roster', ['GPA'], [], new Map())).toBe('grades');
    expect(findRefusal('roster', ['Notes'], rows(['F-1']), new Map())).toBe('immigration');
    expect(findRefusal('roster', ['Notes'], rows(['fine']), new Map())).toBeNull();
  });
});

describe('headers and columns', () => {
  it('normalizes names and finds fields', () => {
    expect(normalize('Class Nbr.')).toBe('classnbr');
    expect(fieldOf('schedule', 'Tot Enrl')).toBe('enrollment');
    expect(fieldOf('roster', 'Name')).toBe('displayName');
    expect(fieldOf('schedule', 'Unknown')).toBeUndefined();
  });
  it('maps by name, lets the admin mapping win and maps each field once', () => {
    const m = buildColumns('schedule', ['Subject', 'Catalog', 'Subject'], { C: 'room' });
    expect(m.byField.get('subject')).toBe(0);
    expect(m.byField.get('room')).toBe(2);
    expect(m.byCol.get(2)).toBe('room');
  });
  it('names columns by letters and checks mapping targets', () => {
    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(26)).toBe('AA');
    expect(isFieldOf('roster', 'email')).toBe(true);
    expect(isFieldOf('roster', 'room')).toBe(false);
    expect(isFieldOf('roster', 5)).toBe(false);
    expect(requiredFields('schedule')).toContain('pattern');
    expect(requiredFields('enrollment')).toContain('enrollment');
    expect(requiredFields('roster')).toContain('email');
  });
});

describe('values', () => {
  it('[R-IMP-005] reads times as text and "ARR" as no fixed time', () => {
    expect(parseTime('09:30 AM')).toBe(570);
    expect(parseTime('9:30pm')).toBe(21 * 60 + 30);
    expect(parseTime('12:00 AM')).toBe(0);
    expect(parseTime('12:15 PM')).toBe(735);
    expect(parseTime('13:30')).toBe(810);
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('13:30 PM')).toBeNull();
    expect(parseTime('09:75 AM')).toBeNull();
    expect(parseTime('soon')).toBeNull();
    expect(isArranged(' ARR ')).toBe(true);
    expect(parseMeetings('ARR', '', '')).toEqual({ ok: true, meetings: [], noFixedTime: true });
    expect(parseMeetings('', '', '')).toEqual({ ok: true, meetings: [], noFixedTime: true });
  });
  it('reads day patterns and meeting times, and names the bad column', () => {
    expect(parseDays('MWF')).toEqual([1, 3, 5]);
    expect(parseDays('TuTh')).toEqual([2, 4]);
    expect(parseDays('TTh')).toEqual([2, 4]);
    expect(parseDays('Sa Su')).toEqual([6, 7]);
    expect(parseDays('MM')).toEqual([1]);
    expect(parseDays('XYZ')).toBeNull();
    expect(parseDays('')).toBeNull();
    const ok = parseMeetings('MW', '09:30 AM', '10:45 AM');
    expect(ok).toEqual({
      ok: true,
      noFixedTime: false,
      meetings: [
        { isoWeekday: 1, startMinute: 570, endMinute: 645 },
        { isoWeekday: 3, startMinute: 570, endMinute: 645 },
      ],
    });
    expect(parseMeetings('QQ', '9:00 AM', '10:00 AM')).toEqual({ ok: false, column: 'pattern' });
    expect(parseMeetings('M', 'x', '10:00 AM')).toEqual({ ok: false, column: 'timeStart' });
    expect(parseMeetings('M', '9:00 AM', 'x')).toEqual({ ok: false, column: 'timeEnd' });
    expect(parseMeetings('M', '10:00 AM', '9:00 AM')).toEqual({ ok: false, column: 'timeEnd' });
  });
  it('[R-IMP-010] keeps leading zeros and drops only a numeric ".0"', () => {
    expect(cleanId('0012345')).toBe('0012345');
    expect(cleanId(' 123456789.0 ')).toBe('123456789');
    expect(cleanId('12.5')).toBe('12.5');
  });
});

describe('email checks', () => {
  it('accepts allow-listed domains and subdomains only', () => {
    expect(checkEmail(' A@Campus.Test ', ['campus.test'])).toEqual({
      result: 'ok',
      email: 'a@campus.test',
    });
    expect(checkEmail('a@mail.campus.test', ['campus.test']).result).toBe('ok');
    expect(checkEmail('a@evilcampus.test', ['campus.test']).result).toBe('domain');
    expect(checkEmail('nope', ['campus.test']).result).toBe('invalid');
    expect(checkEmail(`${'a'.repeat(250)}@campus.test`, ['campus.test']).result).toBe('invalid');
  });
});
