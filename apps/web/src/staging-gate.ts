export interface HostingConfig {
  readonly hosting: { readonly rewrites: readonly { readonly source: string }[] };
}

const apiOf = (c: HostingConfig): string[] =>
  c.hosting.rewrites.map((r) => r.source).filter((s) => s.startsWith('/api/'));

/**
 * Same-origin calls (P-56): every `/api` rewrite of the main Hosting config must also be in the
 * trial channel's config, so the browser reads the `Date` header and nothing goes cross-origin.
 */
// @rule R-SEC-066
export function rewriteProblems(main: HostingConfig, trial: HostingConfig): string[] {
  const want = apiOf(main);
  const have = new Set(apiOf(trial));
  const missing = want.filter((s) => !have.has(s));
  if (want.length === 0) return ['the main Hosting config has no /api rewrites to compare with'];
  return missing.length === 0
    ? []
    : [
        `the trial Hosting config lacks ${missing.length} /api rewrite(s): ${missing.slice(0, 3).join(', ')}`,
      ];
}

/** A cross-origin functions address is refused on the trial channel: calls use `/api`. */
export function functionsUrlProblems(url: string | undefined): string[] {
  return (url ?? '') === ''
    ? []
    : ['VITE_FUNCTIONS_URL must be empty on the trial channel: calls use /api'];
}
