// Generates src/ds/tokens.css from the design system's tokens.json (the source of truth).
// Run `pnpm --filter @scheduler/web tokens` after the design system is re-synced.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../design-system/project/tokens.json', import.meta.url);
const out = new URL('../src/ds/tokens.css', import.meta.url);

export function buildCss(tokens) {
  const themes = tokens.color.themes.map((t) => t.id);
  const block = (theme) =>
    tokens.color.tokens
      .map((t) => `  --${t.name}: ${t.value[theme]};`)
      .concat(tokens.shadow.tokens.map((t) => `  --${t.name}: ${t.value[theme]};`))
      .join('\n');
  const flat = (group) => group.tokens.map((t) => `  --${t.name}: ${t.value};`);
  const shared = [
    `  --font-sans: ${tokens.type.families.sans};`,
    `  --font-mono: ${tokens.type.families.mono};`,
    ...['spacing', 'radius', 'size', 'blur', 'saturate', 'layout'].flatMap((k) => flat(tokens[k])),
  ].join('\n');
  const parts = ['/* Generated from design-system/project/tokens.json. Do not edit. */'];
  parts.push(`:root {\n${shared}\n${block('light')}\n}`);
  for (const id of themes) parts.push(`[data-theme='${id}'] {\n${block(id)}\n}`);
  return `${parts.join('\n\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(out, buildCss(JSON.parse(readFileSync(root, 'utf8'))));
}
