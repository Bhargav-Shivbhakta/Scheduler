export interface PingResult {
  readonly ok: true;
}

/** Empty callable body: proves the Functions package builds and is wired up. */
export function pingHandler(): PingResult {
  return { ok: true };
}
