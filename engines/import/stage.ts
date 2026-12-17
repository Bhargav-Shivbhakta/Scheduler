import { COURSE_CHUNK, ROSTER_CHUNK, STAGE_DOCS_PER_TX } from './limits';
import { rowsPath } from './paths';
import type { ImportDeps } from './ports';
import type { ImportKind, Staged } from './types';

export function chunkRows<T extends Staged>(kind: ImportKind, staged: readonly T[]): T[][] {
  const size = kind === 'roster' ? ROSTER_CHUNK : COURSE_CHUNK;
  const out: T[][] = [];
  for (let i = 0; i < staged.length; i += size) out.push(staged.slice(i, i + size));
  return out;
}

/** Writes the staged rows in transactions of at most 200 documents each. */
export async function writeChunks(
  deps: ImportDeps,
  at: { orgId: string; unitId: string; importId: string },
  chunks: readonly (readonly Staged[])[],
): Promise<void> {
  for (let from = 0; from < chunks.length; from += STAGE_DOCS_PER_TX) {
    await deps.runtime.transact((s) => {
      chunks.slice(from, from + STAGE_DOCS_PER_TX).forEach((rows, k) => {
        const index = from + k;
        s.tx.set(rowsPath(at.orgId, at.unitId, at.importId, index), {
          orgId: at.orgId,
          unitId: at.unitId,
          index,
          rows,
        });
      });
      return Promise.resolve();
    });
  }
}
