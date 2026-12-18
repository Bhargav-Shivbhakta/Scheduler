import { useState } from 'react';
import type { AdminContracts2, Tester } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { todayIn } from '../../api/week';
import { formatDate } from '../../time';
import { calendarDate } from './admin-model';
import { LoadState, Table, useAdmin } from './parts';
import { Edit, Invite } from './TesterForms';
import { TrialGate } from './TrialGate';
import { zoneName } from './admin-model';

const ROLE = S.admin.testers.roleNames as Readonly<Record<string, string>>;

type TesterList = AdminContracts2['trialAdmin.list']['out'];

function TesterRow(props: { readonly t: Tester; readonly onOpen: () => void }) {
  const { t } = props;
  const agreed =
    !t.agreed || t.consentRecordedAt === null
      ? S.admin.testers.notAgreed
      : fmt(S.admin.testers.agreed, {
          date: formatDate(`${t.consentRecordedAt}T12:00:00Z`, 'UTC'),
        });
  const roles = t.roles.flatMap((r) => r.roles.map((x) => ROLE[x] ?? x));
  return (
    <tr>
      <th scope="row">{t.email}</th>
      <td data-label={S.admin.testers.rolesCol}>{[...new Set(roles)].join(', ')}</td>
      <td data-label={S.admin.testers.agreementCol}>{agreed}</td>
      <td data-label="">
        <Button
          variant="secondary"
          aria-label={`${S.admin.testers.grant}: ${t.email}`}
          onClick={props.onOpen}
        >
          {S.admin.testers.grant}
        </Button>
      </td>
    </tr>
  );
}

function TesterTable(props: { readonly d: TesterList; readonly onOpen: (t: Tester) => void }) {
  const H = S.admin.testers;
  if (props.d.testers.length === 0) return <p className="app-text">{H.empty}</p>;
  return (
    <Table caption={H.caption} head={[H.emailCol, H.rolesCol, H.agreementCol, '']}>
      {props.d.testers.map((t) => (
        <TesterRow key={t.email} t={t} onOpen={() => props.onOpen(t)} />
      ))}
    </Table>
  );
}

function Header({ d }: { readonly d: TesterList }) {
  const { zone, trialEndsOn } = useAdmin();
  const tz = d.timeZone ?? zone;
  // The server sends the trial's last instant; the screen names its date in the organization's zone.
  const ends =
    d.trialEndsAt === undefined || d.trialEndsAt === null
      ? trialEndsOn
      : todayIn(Date.parse(d.trialEndsAt), tz);
  return (
    <>
      {ends === undefined ? null : (
        <p className="app-text">
          {fmt(S.admin.testers.header, {
            date: calendarDate(ends),
            zone: zoneName(ends, tz),
          })}
        </p>
      )}
      <p className="app-text">{S.admin.testers.notice}</p>
      <p className="app-muted">{S.admin.testers.ownerNote}</p>
    </>
  );
}

/** A11: the platform owner's tester list for a trial organization (`#/owner/trial`, T2-017 section 3). */
export function Testers() {
  const { api } = useApp();
  const [sheet, setSheet] = useState<'invite' | Tester | undefined>(undefined);
  const load = useLoad(() => api.call('trialAdmin.list', {}));
  const done = () => {
    setSheet(undefined);
    load.reload();
  };
  return (
    <div className="app-stack">
      <LoadState load={load} empty={() => null}>
        {(d) => (
          <>
            <Header d={d} />
            {d.gate === undefined ? null : <TrialGate gate={d.gate} onDone={load.reload} />}
            {(d.units ?? []).length === 0 ? (
              <p className="app-text">{S.admin.testers.noUnits}</p>
            ) : (
              <Button onClick={() => setSheet('invite')}>{S.admin.testers.invite}</Button>
            )}
            <TesterTable d={d} onOpen={setSheet} />
          </>
        )}
      </LoadState>
      {sheet === 'invite' ? (
        <Invite units={load.data?.units ?? []} onClose={() => setSheet(undefined)} onDone={done} />
      ) : null}
      {typeof sheet === 'object' ? (
        <Edit
          t={sheet}
          units={load.data?.units ?? []}
          onClose={() => setSheet(undefined)}
          onDone={done}
        />
      ) : null}
    </div>
  );
}
