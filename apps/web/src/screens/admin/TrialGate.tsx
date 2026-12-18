import { useState } from 'react';
import type { GateItem } from '../../api/types';
import { OWNER_GATE_ITEMS } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { adminMessage } from './admin-errors';
import { calendarDate } from './admin-model';
import { Table, useAdmin } from './parts';
import { DateField } from './TempFields';

const LABELS = S.admin.testers.gateItems as Readonly<Record<string, string>>;
const OWNERS = OWNER_GATE_ITEMS as Readonly<Record<string, 3 | 4>>;

function Entry(props: { readonly item: 3 | 4; readonly onDone: () => void }) {
  const { api } = useApp();
  const online = useOnline();
  const { zone } = useAdmin();
  const act = useAction();
  const [date, setDate] = useState('');
  const save = () =>
    void act.run(async () => {
      await api.call('trialAdmin.setGateDate', { item: props.item, date });
      props.onDone();
    });
  return (
    <>
      <DateField label={S.admin.testers.gateDate} value={date} onChange={setDate} />
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
      <Button variant="secondary" disabled={date === '' || act.busy || !online} onClick={save}>
        {S.admin.testers.gateSave}
      </Button>
    </>
  );
}

function Status({ g }: { readonly g: GateItem }) {
  return (
    <>
      {g.done
        ? fmt(S.admin.testers.gateDone, { date: g.date === null ? '' : calendarDate(g.date) })
        : S.admin.testers.gateOpen}
    </>
  );
}

/** The trial setup checks. The owner dates the two that are theirs; the rest are set by operations (T2-017). */
export function TrialGate(props: {
  readonly gate: readonly GateItem[];
  readonly onDone: () => void;
}) {
  const H = S.admin.testers;
  return (
    <section className="app-stack" aria-labelledby="gate-h">
      <h2 className="sc-heading" id="gate-h">
        {H.gate}
      </h2>
      <Table caption={H.gateCaption} head={[H.gateCheck, H.gateStatus, '']}>
        {props.gate.map((g) => {
          const item = OWNERS[g.key];
          return (
            <tr key={g.key}>
              <th scope="row">{LABELS[g.key] ?? g.key}</th>
              <td data-label={H.gateStatus}>
                <Status g={g} />
              </td>
              <td data-label="">
                {item === undefined ? null : <Entry item={item} onDone={props.onDone} />}
              </td>
            </tr>
          );
        })}
      </Table>
    </section>
  );
}
