/**
 * The only logger screens may use. It records an event name and a typed code, nothing else:
 * never paths, names, hours, codes the person typed, tokens or calendar links (R-PRV-014).
 */
const ALLOWED = /^[A-Z_]{2,40}$/;

export function logEvent(event: string, code?: string): void {
  const safe = code !== undefined && ALLOWED.test(code) ? code : undefined;
  if (import.meta.env.DEV) console.info(safe === undefined ? event : `${event} ${safe}`);
}
