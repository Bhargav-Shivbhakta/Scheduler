import { fmt, S } from '../copy';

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

export type Answered = 'saved' | undefined;

export interface PageWords {
  readonly title: string;
  readonly text: string;
  /** True while the question is still open; false once the yes is on file. */
  readonly asking: boolean;
}

/**
 * What the page says, from the server's own course name (R-EXM-046, Legal's wording). Once the
 * yes is on file the page says only that; it never says hours are credited or a record approved.
 */
export function pageWords(course: string, confirmed: boolean, answered: Answered): PageWords {
  const title = fmt(S.enrolPage.title, { course });
  if (answered === 'saved')
    return { title, text: fmt(S.enrolPage.done, { course }), asking: false };
  if (confirmed) return { title, text: fmt(S.enrolPage.already, { course }), asking: false };
  return { title, text: fmt(S.enrolPage.taking, { course }), asking: true };
}

/** A link the server refuses is said as "not valid"; any other failure keeps its own sentence. */
export const failureText = (code: string, message: string): string =>
  code === 'INVALID_INPUT' || code === 'NOT_AUTHORIZED' ? S.enrolPage.bad : message;
