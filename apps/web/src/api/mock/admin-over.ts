import { DECLINE_REASONS, type Input, type OverCapRow } from '../types';
import { disclose, fail, record, requireUnit } from './admin-guard';
import type { MockState } from './state';

const PATH = /^(orgs\/[\w-]+\/units\/[\w-]+)\/overcapRequests\/([\w-]+)$/;

const lapsed = (r: OverCapRow, now: number): boolean => now >= Date.parse(r.expiresAt);
/** One request as the server sends it: this department's numbers only, or none (L3C-3). */
function view(s: MockState, r: OverCapRow, now: number): OverCapRow {
  const { numbers, ...rest } = r;
  return {
    ...rest,
    ...(s.admin.noNumbers || numbers === undefined ? {} : { numbers: { ...numbers } }),
    state: r.state === 'pending' && lapsed(r, now) ? 'expired' : r.state,
  };
}

/** `overcap.list`: one unit, soonest expiry first, an audited read naming every worker returned. */
export function list(s: MockState, input: Input<'overcap.list'>, now: number) {
  const unitId = requireUnit(s, input.unitPath, 'overcap.list');
  const rows = s.admin.requests
    .filter((r) => r.unitId === unitId)
    .map((r) => view(s, r, now))
    .filter((r) => r.state === input.state)
    .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
  disclose(s, 'overcap.list', unitId);
  return { rows: rows.map(({ ...r }) => r), nextAfter: null };
}

function find(
  s: MockState,
  path: unknown,
): { row: MockState['admin']['requests'][number]; unitId: string } {
  const m = typeof path === 'string' ? PATH.exec(path) : null;
  if (m === null) return fail('INVALID_INPUT');
  const unitId = requireUnit(s, m[1], 'overcap');
  const row = s.admin.requests.find((r) => r.requestPath === path);
  if (row === undefined) return fail('REQUEST_NOT_FOUND');
  return { row, unitId };
}

export function get(s: MockState, input: Input<'overcap.get'>, now: number): OverCapRow {
  const { row, unitId } = find(s, input.requestPath);
  disclose(s, 'overcap.get', unitId);
  return view(s, row, now);
}

function checkDecision(d: Input<'overcap.decide'>['decision']): void {
  const ok =
    d.kind === 'approve'
      ? d.coordinatorConfirmed === true && d.textVersion === 'coordinator-v1'
      : (DECLINE_REASONS as readonly string[]).includes(d.reason);
  if (!ok) fail('INVALID_INPUT');
}

/**
 * `overcap.decide`, in the engine's order (`engines/booking/overcap/decide.ts`): the request, the
 * person's own request, the version, the state, the expiry, then whether it can be approved.
 */
export function decide(s: MockState, input: Input<'overcap.decide'>, now: number) {
  checkDecision(input.decision);
  const { row, unitId } = find(s, input.requestPath);
  if (row.needsOtherCoordinator) fail('SELF_DECISION');
  disclose(s, 'overcap.decide', unitId);
  if (row.version !== input.version) return fail('VERSION_CONFLICT');
  if (row.state !== 'pending') return fail('REQUEST_NOT_PENDING');
  if (lapsed(row, now)) return fail('REQUEST_EXPIRED');
  if (input.decision.kind === 'approve' && row.numbers?.approvable !== true)
    return fail('OVER_CAP_NOT_APPROVABLE');
  const state = input.decision.kind === 'approve' ? 'approved' : 'declined';
  Object.assign(row, { state, version: row.version + 1 });
  record(s, `overcap.${state}`, row.id);
  return {
    requestPath: row.requestPath,
    state,
    version: row.version,
    allocatedMinutes: state === 'approved' ? (row.numbers?.maxGradingMinutes ?? null) : null,
  };
}
