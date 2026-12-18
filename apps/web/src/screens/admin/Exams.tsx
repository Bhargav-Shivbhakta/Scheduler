import type { ExamRow } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { formatRange } from '../../time';
import { LoadState, Table, useAdmin, useUnit } from './parts';

const stateText = (state: ExamRow['state']): string =>
  state === 'frozen'
    ? S.admin.exams.frozen
    : state === 'cancelled'
      ? S.admin.exams.cancelled
      : S.admin.exams.open;

/** A10: every exam of the department. Change and cancel after the lock use the exam editor of the professor screens (R-ACC-015). */
export function Exams() {
  const { api, now } = useApp();
  const { zone } = useAdmin();
  const { unit, unitPath, picker } = useUnit();
  // The server answers at most 120 days: 30 days back and 90 ahead (T2-018).
  const at = now();
  const from = new Date(at - 30 * 86_400_000).toISOString();
  const to = new Date(at + 90 * 86_400_000).toISOString();
  const load = useLoad(() => api.call('events.listUnit', { unitPath, from, to }), unitPath);
  return (
    <div className="app-stack">
      {picker}
      <LoadState
        load={load}
        empty={(d) =>
          d.events.length === 0 ? fmt(S.admin.exams.empty, { unit: unit?.name ?? '' }) : null
        }
      >
        {(d) => (
          <Table
            caption={S.admin.exams.caption}
            head={[S.admin.exams.titleCol, S.admin.exams.whenCol, S.admin.exams.stateCol]}
          >
            {d.events.map((e) => (
              <tr key={e.eventPath}>
                <th scope="row">{e.title}</th>
                <td data-label={S.admin.exams.whenCol}>
                  {formatRange(e.startsAt, e.endsAt, zone)}
                </td>
                <td data-label={S.admin.exams.stateCol}>{stateText(e.state)}</td>
              </tr>
            ))}
          </Table>
        )}
      </LoadState>
    </div>
  );
}
