import strings from './strings.json';

/** All user-facing copy lives in strings.json so Legal can review it in one place. */
export const S = strings;

type Vars = Readonly<Record<string, string | number>>;

/** Fills `{name}` placeholders. A missing value is left visible so tests catch it. */
export function fmt(template: string, vars: Vars = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = vars[key];
    return value === undefined ? whole : String(value);
  });
}

export function spotsLeft(n: number): string {
  if (n <= 0) return S.exams.left_none;
  return n === 1 ? S.exams.left_one : fmt(S.exams.left_other, { n });
}
