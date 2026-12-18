import type { Member } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { lastDayText } from './temp-model';
import { adminMessage } from './admin-errors';
import { nextPageOf, useCursors } from './cursors';
import { LoadState, Pager, Table, useAdmin, useUnit } from './parts';

const ROLE = S.admin.roster.role as Readonly<Record<string, string>>;

function Reinstate({
  m,
  unitPath,
  reload,
}: {
  readonly m: Member;
  readonly unitPath: string;
  readonly reload: () => void;
}) {
  const { api } = useApp();
  const { zone } = useAdmin();
  const online = useOnline();
  const act = useAction();
  const go = () =>
    void act.run(async () => {
      await api.call('imports.reinstate', {
        unitPath,
        termId: m.removedInTerm ?? '',
        personId: m.personId,
      });
      reload();
    });
  return (
    <>
      <Button
        variant="secondary"
        disabled={act.busy || !online}
        onClick={go}
        aria-label={`${S.admin.roster.reinstate}: ${m.displayName}`}
      >
        {S.admin.roster.reinstate}
      </Button>
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
    </>
  );
}

function MemberRow(props: {
  readonly m: Member;
  readonly unitPath: string;
  readonly reload: () => void;
}) {
  const { m } = props;
  const { zone, trial } = useAdmin();
  const end = m.endsAt === null ? S.admin.roster.untilTermEnd : lastDayText(m.endsAt, zone);
  return (
    <tr>
      <th scope="row">{m.displayName}</th>
      <td data-label={S.admin.roster.roleCol}>{ROLE[m.role]}</td>
      <td data-label={S.admin.roster.endCol}>{m.active ? end : ''}</td>
      <td data-label="">
        {m.active || trial || m.removedInTerm === undefined ? null : (
          <Reinstate m={m} unitPath={props.unitPath} reload={props.reload} />
        )}
      </td>
    </tr>
  );
}

/** A8: active members with role and access end; a person an import removed can be reinstated (T-58). */
export function Roster() {
  const { api } = useApp();
  const { unitPath, picker } = useUnit();
  const paging = useCursors(unitPath);
  const { cursor } = paging;
  const load = useLoad(
    () => api.call('members.list', { unitPath, ...(cursor === undefined ? {} : { cursor }) }),
    `${unitPath}:${cursor ?? ''}`,
  );
  return (
    <div className="app-stack">
      {picker}
      <LoadState load={load} empty={(d) => (d.members.length === 0 ? S.admin.roster.empty : null)}>
        {(d) => (
          <>
            <Table
              caption={S.admin.roster.caption}
              head={[S.admin.roster.nameCol, S.admin.roster.roleCol, S.admin.roster.endCol, '']}
            >
              {d.members.map((m) => (
                <MemberRow key={m.membershipPath} m={m} unitPath={unitPath} reload={load.reload} />
              ))}
            </Table>
            <Pager
              page={paging.page}
              next={nextPageOf(paging.page, d.nextCursor)}
              onPage={(n) => paging.go(n, d.nextCursor)}
            />
          </>
        )}
      </LoadState>
    </div>
  );
}
