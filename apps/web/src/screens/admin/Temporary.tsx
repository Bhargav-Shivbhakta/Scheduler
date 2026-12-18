import { useState } from 'react';
import type { AdminContracts2, Member } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { nextPageOf, useCursors } from './cursors';
import { daysLeft, endsSoonText, lastDayText } from './temp-model';
import { temporaryPage } from './temp-page';
import { TempAdd } from './TempAdd';
import { TempChange } from './TempChange';
import { LoadState, Pager, Table, useAdmin, useUnit } from './parts';

type Open =
  | { readonly kind: 'add' }
  | { readonly kind: 'extend' | 'endEarly'; readonly member: Member }
  | undefined;

function SetBy({ m }: { readonly m: Member }) {
  if (m.setBy === null) return null;
  // The server names an import or a coordinator; the approved sentence names the role (L14, T-77).
  const role = S.admin.temp.setByRoles[m.setBy.role === 'import' ? 'system' : 'unit_admin'];
  const text = fmt(S.admin.temp.setBy, { role, name: m.setBy.displayName ?? '' });
  return (
    <span className="app-muted">
      {' '}
      {m.setBy.displayName === null ? text.replace(/: $/, '') : text}
    </span>
  );
}

function Actions(props: {
  readonly m: Member;
  readonly onOpen: (k: 'extend' | 'endEarly') => void;
}) {
  return (
    <div className="app-row">
      {(['extend', 'endEarly'] as const).map((k) => (
        <Button
          key={k}
          variant="secondary"
          aria-label={`${S.admin.temp[k]}: ${props.m.displayName}`}
          onClick={() => props.onOpen(k)}
        >
          {S.admin.temp[k]}
        </Button>
      ))}
    </div>
  );
}

function TempRow(props: {
  readonly m: Member;
  readonly onOpen: (k: 'extend' | 'endEarly') => void;
}) {
  const { now } = useApp();
  const { trial, zone } = useAdmin();
  const { m } = props;
  const left = m.endsAt === null ? null : daysLeft(m.endsAt, now(), zone);
  const badge =
    left === null || left > 7 ? null : left <= 0 ? S.admin.temp.endsToday : endsSoonText(left);
  return (
    <tr>
      <th scope="row">
        {m.displayName}
        <SetBy m={m} />
      </th>
      <td data-label={S.admin.temp.endsOn}>
        {m.endsAt === null ? '' : lastDayText(m.endsAt, zone)}
        {badge === null ? null : <span className="app-badge">{badge}</span>}
      </td>
      <td data-label="">{trial ? null : <Actions m={m} onOpen={props.onOpen} />}</td>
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
  readonly onPage: (n: number, next: string | null) => void;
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
      <Pager
        page={props.page}
        next={nextPageOf(props.page, props.d.nextCursor)}
        onPage={(n) => props.onPage(n, props.d.nextCursor)}
      />
    </>
  );
}

function useTemps(unitPath: string) {
  const { api } = useApp();
  const paging = useCursors(unitPath);
  const { cursor } = paging;
  const [open, setOpen] = useState<Open>(undefined);
  const load = useLoad(() => temporaryPage(api, unitPath, cursor), `${unitPath}:${cursor ?? ''}`);
  const done = () => {
    setOpen(undefined);
    load.reload();
  };
  return { page: paging.page, setPage: paging.go, open, setOpen, load, done };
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
