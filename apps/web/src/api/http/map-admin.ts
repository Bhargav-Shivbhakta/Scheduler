import type { Input, OverCapNumbers2, OverCapRow } from '../types';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const NUMBER_KEYS = [
  'allocatedMinutes',
  'proctoringMinutes',
  'limitMinutes',
  'maxGradingMinutes',
] as const;

/** This department's numbers when the server sends them whole; any other shape is no numbers at all. */
function numbersOf(v: unknown): OverCapNumbers2 | undefined {
  if (!isRecord(v) || typeof v['weekStart'] !== 'string' || typeof v['approvable'] !== 'boolean')
    return undefined;
  if (!NUMBER_KEYS.every((k) => typeof v[k] === 'number')) return undefined;
  return {
    weekStart: v['weekStart'],
    allocatedMinutes: v['allocatedMinutes'] as number,
    proctoringMinutes: v['proctoringMinutes'] as number,
    limitMinutes: v['limitMinutes'] as number,
    maxGradingMinutes: v['maxGradingMinutes'] as number,
    approvable: v['approvable'],
  };
}

/** Only the fields the decision screens show are kept from Booking's request view. */
function rowOf(view: Record<string, unknown>, requestPath: string): OverCapRow {
  const numbers = numbersOf(view['numbers']);
  return {
    ...(typeof view['displayName'] === 'string' ? { displayName: view['displayName'] } : {}),
    ...(typeof view['examTitle'] === 'string' ? { examTitle: view['examTitle'] } : {}),
    ...(numbers === undefined ? {} : { numbers }),
    id: String(view['id']),
    requestPath,
    personId: String(view['personId']),
    weekKey: String(view['weekKey']),
    requestedMinutes: Number(view['requestedMinutes']),
    reasonCode: String(view['reasonCode']),
    otherCampusJob:
      view['otherCampusJob'] === 'yes' || view['otherCampusJob'] === 'no'
        ? view['otherCampusJob']
        : null,
    state: String(view['state']),
    expiresAt: String(view['expiresAt']),
    version: Number(view['version']),
    needsOtherCoordinator: view['needsOtherCoordinator'] === true,
  };
}

/** The answer the coordinator screens read for the over-20 callables; other names pass through. */
export function adminFromWire(name: string, input: unknown, result: unknown): unknown {
  if (!isRecord(result)) return result;
  if (name === 'overcap.list') {
    const base = (input as Input<'overcap.list'>).unitPath;
    const rows = Array.isArray(result['rows']) ? result['rows'] : [];
    return {
      rows: rows
        .filter(isRecord)
        .map((r) => rowOf(r, `${base}/overcapRequests/${String(r['id'])}`)),
      nextAfter: typeof result['nextAfter'] === 'string' ? result['nextAfter'] : null,
    };
  }
  if (name === 'overcap.get') return rowOf(result, (input as Input<'overcap.get'>).requestPath);
  return result;
}
