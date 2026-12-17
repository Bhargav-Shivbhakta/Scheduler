import { ImportError } from './errors';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Decodes the five XML entities and numeric references; anything else stays as written. */
export function decode(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (whole, name: string) => {
    if (name.startsWith('#')) {
      const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[name] ?? whole;
  });
}

/** Refuses documents that declare entities or DTDs (expansion attacks). */
export function requireSafeXml(xml: string): string {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new ImportError('BAD_FILE', 'The workbook is not valid.');
  return xml;
}

/** The text of every `<t>` inside a fragment, joined (rich-text runs become one string). */
export function textOf(fragment: string): string {
  const parts = [...fragment.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)];
  return parts.map((m) => decode(m[1] as string)).join('');
}
