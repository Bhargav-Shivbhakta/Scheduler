import type { Api } from '../../api/client';
import type { AdminContracts2 } from '../../api/types';

type Members = AdminContracts2['members.list']['out'];
const MAX_EMPTY_READS = 10;

/** The server lists every worker; this page keeps the temporary ones and reads on while a page has none (T2-018). */
export async function temporaryPage(
  api: Api,
  unitPath: string,
  start: string | undefined,
): Promise<Members> {
  let cursor = start;
  for (let reads = 0; ; reads += 1) {
    const r = await api.call('members.list', {
      unitPath,
      ...(cursor === undefined ? {} : { cursor }),
    });
    const members = r.members.filter((m) => m.kind === 'temporary');
    if (members.length > 0 || r.nextCursor === null || reads >= MAX_EMPTY_READS)
      return { members, nextCursor: r.nextCursor };
    cursor = r.nextCursor;
  }
}
