import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { formatRange } from '../../time';
import { LoadState, Table, useAdmin, useUnit } from './parts';

/** A10: every exam of the department. Change and cancel after the lock use the exam editor of the professor screens (R-ACC-015). */
export function Exams() {
  const { api, now } = useApp();
  const { zone } = useAdmin();
  const { unit, unitPath, picker } = useUnit();
  const from = new Date(now() - 30 * 86_400_000).toISOString();
  const to = new Date(now() + 180 * 86_400_000).toISOString();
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
                <td data-label={S.admin.exams.stateCol}>
                  {e.canEdit ? S.admin.exams.open : S.admin.exams.frozen}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </LoadState>
    </div>
  );
}
