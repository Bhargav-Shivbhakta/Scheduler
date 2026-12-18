import { useState } from 'react';
import type { UnitTotal } from '../../api/types';
import { addDays, todayIn } from '../../api/week';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { calendarDate } from './admin-model';
import { LoadState, Pager, Table, useAdmin } from './parts';

function UnitTable({ rows }: { readonly rows: readonly UnitTotal[] }) {
  const H = S.admin.units;
  return (
    <Table caption={H.caption} head={[H.unitCol, H.workersCol, H.minutesCol]}>
      {rows.map((u) => (
        <tr key={u.unitId}>
          <th scope="row">{u.name}</th>
          <td data-label={H.workersCol}>{u.workers}</td>
          <td data-label={H.minutesCol}>{u.scheduledMinutes}</td>
        </tr>
      ))}
    </Table>
  );
}

/** A12: per department, a head count and scheduled minutes. No person's row and no drill-down (R13-4). */
export function UnitTotals() {
  const { api, now } = useApp();
  const { orgId, zone } = useAdmin();
  const [page, setPage] = useState<readonly string[]>([]);
  const today = todayIn(now(), zone);
  const from = `${today.slice(0, 7)}-01T00:00:00.000Z`;
  const to = `${addDays(today, 0)}T23:59:59.999Z`;
  const cursor = page[page.length - 1];
  const input = {
    orgPath: `orgs/${orgId}`,
    from,
    to,
    ...(cursor === undefined ? {} : { afterId: cursor }),
  };
  const load = useLoad(() => api.call('reports.hours', input), `${orgId}:${cursor ?? ''}`);
  return (
    <div className="app-stack">
      <p className="app-text">{S.admin.units.intro}</p>
      <p className="app-muted">
        {fmt(S.admin.units.period, {})}: {calendarDate(from.slice(0, 10))} {'–'}{' '}
        {calendarDate(today)}
      </p>
      <LoadState load={load} empty={(d) => (d.rows.length === 0 ? S.admin.units.empty : null)}>
        {(d) => (
          <>
            <p className="app-text">{d.notice}</p>
            <UnitTable rows={d.rows} />
            <Pager
              page={page.length}
              next={d.next === null ? null : page.length + 1}
              onPage={(n) => setPage(n > page.length ? [...page, d.next ?? ''] : page.slice(0, n))}
            />
          </>
        )}
      </LoadState>
    </div>
  );
}
