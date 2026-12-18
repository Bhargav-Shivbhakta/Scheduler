import { useState } from 'react';
import type { AdminContracts2, Member } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { daysLeft, lastDayText } from './temp-model';
import { TempAdd } from './TempAdd';
import { TempChange } from './TempChange';
import { LoadState, Pager, Table, useAdmin, useUnit } from './parts';

type Open =
  | { readonly kind: 'add' }
  | { readonly kind: 'extend' | 'endEarly'; readonly member: Member }
  | undefined;

function TempRow(props: {
  readonly m: Member;
  readonly onOpen: (k: 'extend' | 'endEarly') => void;
}) {
  const { now } = useApp();
  const { trial, zone } = useAdmin();
  const { m } = props;
  const left = m.endsAt === null ? null : daysLeft(m.endsAt, now(), zone);
  const badge =
    left === null || left > 7
      ? null
      : left <= 0
        ? S.admin.temp.endsToday
        : left === 1
          ? S.admin.temp.endsSoonOne
          : fmt(S.admin.temp.endsSoon, { n: left });
  return (
    <tr>
      <th scope="row">{m.displayName}</th>
      <td data-label={S.admin.temp.endsOn}>
        {m.endsAt === null ? '' : lastDayText(m.endsAt, zone)}
        {badge === null ? null : <span className="app-badge">{badge}</span>}
      </td>
      <td data-label="">
        {trial ? null : (
          <div className="app-row">
            {(['extend', 'endEarly'] as const).map((k) => (
              <Button
                key={k}
                variant="secondary"
                aria-label={`${S.admin.temp[k]}: ${m.displayName}`}
                onClick={() => props.onOpen(k)}
              >
                {S.admin.temp[k]}
              </Button>
            ))}
          </div>
        )}
      </td>
    </tr>
  );
}

function Dialogs(props: {
  readonly open: Open;
  readonly unitPath: string;
  readonly unit: string;
  readonly onClose: () => void;
  readonly onDone: () => void;
  readonly fresh: (m: Member) => Member;
  readonly onConflict: () => void;
}) {
  const { open, ...rest } = props;
  if (open === undefined) return null;
  if (open.kind === 'add') return <TempAdd {...rest} />;
  return (
    <TempChange
      mode={open.kind}
      member={rest.fresh(open.member)}
      onConflict={rest.onConflict}
      unitPath={rest.unitPath}
      onClose={rest.onClose}
      onDone={rest.onDone}
    />
  );
}

type Members = AdminContracts2['members.list']['out'];

function List(props: {
  readonly d: Members;
  readonly page: number;
  readonly onPage: (n: number) => void;
  readonly onOpen: (k: 'extend' | 'endEarly', m: Member) => void;
}) {
  return (
    <>
      <Table
        caption={S.admin.temp.caption}
        head={[S.admin.roster.nameCol, S.admin.temp.endsOn, '']}
      >
        {props.d.members.map((m) => (
          <TempRow key={m.membershipPath} m={m} onOpen={(kind) => props.onOpen(kind, m)} />
        ))}
      </Table>
      <Pager page={props.page} next={props.d.nextPage} onPage={props.onPage} />
    </>
  );
}

function useTemps(unitPath: string) {
  const { api } = useApp();
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Open>(undefined);
  const load = useLoad(
    () => api.call('members.list', { unitPath, page, kind: 'temporary' }),
    `${unitPath}:${page}`,
  );
  const done = () => {
    setOpen(undefined);
    load.reload();
  };
  return { page, setPage, open, setOpen, load, done };
}

/** A7: temporary proctors and when their access ends. In a trial org it only reads (L3-14). */
export function Temporary() {
  const { trial } = useAdmin();
  const { unit, unitPath, picker } = useUnit();
  const t = useTemps(unitPath);
  const name = unit?.name ?? '';
  return (
    <div className="app-stack">
      {picker}
      <p className="app-text">{fmt(S.admin.temp.intro, { product: S.app.name })}</p>
      {trial ? (
        <p className="app-text">{S.admin.temp.trialOff}</p>
      ) : (
        <Button onClick={() => t.setOpen({ kind: 'add' })}>{S.admin.temp.add}</Button>
      )}
      <LoadState
        load={t.load}
        empty={(d) => (d.members.length === 0 ? fmt(S.admin.temp.empty, { unit: name }) : null)}
      >
        {(d) => (
          <List
            d={d}
            page={t.page}
            onPage={t.setPage}
            onOpen={(kind, member) => t.setOpen({ kind, member })}
          />
        )}
      </LoadState>
      <Dialogs
        open={t.open}
        unitPath={unitPath}
        unit={name}
        onClose={() => t.setOpen(undefined)}
        onDone={t.done}
        fresh={(m) => t.load.data?.members.find((x) => x.personId === m.personId) ?? m}
        onConflict={t.load.reload}
      />
    </div>
  );
}
