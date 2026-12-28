import { createRequire } from 'node:module';

export type PlannedFile = { path: string; does: string; funcs: string[]; block: number; screens?: string[] };
type Design = { files: PlannedFile[]; blocks: { name: string }[]; screenName: (v: string) => string };

/** The plan comes from the design page itself, so there is one list, not two. */
export function loadDesign(root: string): Design {
  const need = createRequire(`${root}/docs/architecture/check.js`);
  const { F, VIEWS } = need('./features.js') as { F: unknown; VIEWS: unknown };
  const { C } = need('./actions.js') as { C: unknown };
  const { PLAN } = need('./plan.js') as { PLAN: { name: string }[] };
  const { ROLES, NAMES } = need('./repo.js') as { ROLES: Record<string, string[]>; NAMES: Record<string, string> };
  const { PANELS } = need('./panels.js') as { PANELS: unknown };
  const { allFiles } = need('./files.js') as { allFiles: (...a: unknown[]) => PlannedFile[] };
  const screenName = (v: string): string => {
    const [role = '', page = ''] = v.split('/');
    return `${ROLES[role]?.[0] ?? role}: ${NAMES[page] ?? page}`;
  };
  return { files: allFiles(C, F, VIEWS, ROLES, NAMES, PLAN, PANELS), blocks: PLAN, screenName };
}

const APP = /^(apps|engines|packs|platform|shared)\//;
const BESIDE = /(\.test\.(ts|tsx)|README\.md|\.json|\.html|\.d\.ts)$/;

/** Code that nobody planned. Either it belongs on the map, or it does not belong in the app. */
export function notOnMap(real: readonly string[], planned: readonly PlannedFile[]): string[] {
  const known = new Set(planned.map((f) => f.path));
  return real.filter((p) => APP.test(p) && !known.has(p) && !BESIDE.test(p));
}

export function render(design: Design, real: ReadonlySet<string>): string {
  const built = design.files.filter((f) => real.has(f.path)).length;
  const out = ['# Every code file', '', `Made by \`pnpm map\` from the design. Don't edit by hand. ${design.files.length} files planned, ${built} built. The picture of each screen is in \`docs/architecture/screens\`.`];
  let folder = '';
  for (const f of [...design.files].sort((a, b) => a.path.localeCompare(b.path))) {
    const at = f.path.slice(0, f.path.lastIndexOf('/'));
    if (at !== folder) out.push('', `## ${at}`, '', '| File | Does | Functions | Block | Screens | Built |', '|---|---|---|---|---|---|');
    folder = at;
    const cells = [`\`${f.path.slice(at.length + 1)}\``, f.does, f.funcs.map((x) => (x.includes(' ') ? x : `\`${x}()\``)).join(', '), `${f.block}`, (f.screens ?? []).map(design.screenName).join(', '), real.has(f.path) ? 'yes' : ''];
    out.push(`| ${cells.map((c) => c.replaceAll('|', '/')).join(' | ')} |`);
  }
  return `${out.join('\n')}\n`;
}
