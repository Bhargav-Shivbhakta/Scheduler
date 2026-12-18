/** One page of paths a job should look at; the next call passes `next` as `after`. */
export interface PathPage {
  readonly paths: readonly string[];
  readonly next?: string;
}

/** Where failures go; only fixed words and a path, never a person (checklist 25). */
export type JobLog = (message: string, detail: Record<string, string>) => void;
export const defaultJobLog: JobLog = (message, detail) => console.error(message, detail);

export const PAGE_SIZE = 100;
export const MAX_PAGES = 20;

export interface JobResult {
  readonly checked: number;
  readonly done: number;
  readonly failed: number;
  readonly truncated: boolean;
}

const codeOf = (error: unknown): string => {
  const e = error as { code?: unknown; name?: unknown } | null;
  return String(e?.code ?? e?.name ?? 'Error');
};

/**
 * Runs `one` for every path of up to 20 pages. A failing path is logged and counted and never
 * stops the rest (checklist 25); `truncated` says more is left for the next run.
 */
export async function eachPath(
  page: (after: string | undefined, limit: number) => Promise<PathPage>,
  one: (path: string) => Promise<boolean>,
  log: JobLog,
): Promise<JobResult> {
  const out = { checked: 0, done: 0, failed: 0 };
  let after: string | undefined;
  let more = true;
  for (let n = 0; n < MAX_PAGES && more; n += 1) {
    const { paths, next } = await page(after, PAGE_SIZE);
    for (const path of paths) {
      out.checked += 1;
      try {
        if (await one(path)) out.done += 1;
      } catch (error) {
        out.failed += 1;
        log('job: item failed', { path, error: codeOf(error) });
      }
    }
    after = next;
    more = next !== undefined;
  }
  return { ...out, truncated: more };
}
