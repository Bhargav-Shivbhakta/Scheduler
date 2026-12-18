/** The page `#/confirm/<offering path>/<term>` (R-EXM-045): the full offering path and its term. */
const ROUTE =
  /^\/confirm\/(orgs\/[\w-]{1,64}\/units\/[\w-]{1,64}\/offerings\/[\w-]{1,64})\/([\w-]{1,64})$/;

export interface ConfirmTarget {
  readonly offeringPath: string;
  readonly termId: string;
}

/** The two values the server will check, or undefined when the path is not exactly this shape. */
export function confirmTarget(path: string): ConfirmTarget | undefined {
  const m = ROUTE.exec(path);
  return m?.[1] === undefined || m[2] === undefined
    ? undefined
    : { offeringPath: m[1], termId: m[2] };
}
