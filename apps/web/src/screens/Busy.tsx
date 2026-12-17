import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { BusyForm } from './BusyForm';
import { useBusy } from './busy-actions';
import { describeBusy } from './busy-model';

export function Busy() {
  const { session } = useApp();
  const b = useBusy();
  const blocks = b.list.data?.blocks ?? [];
  const note = b.action.error === undefined ? b.note : undefined;
  return (
    <>
      <p className="app-muted">{S.busy.intro}</p>
      {b.list.error === undefined ? null : <Notice kind="error">{b.list.error.message}</Notice>}
      {b.action.error === undefined ? null : <Notice kind="error">{b.action.error.message}</Notice>}
      {note === undefined ? null : <Notice kind={note.kind}>{note.text}</Notice>}
      {b.undo === undefined ? null : (
        <Button variant="secondary" onClick={() => void b.restore()}>
          {S.busy.undo}
        </Button>
      )}
      <BusyForm busy={b.action.busy} onAdd={(f) => void b.add(f)} />
      {b.list.data !== undefined && blocks.length === 0 ? (
        <p className="app-text">{S.busy.empty}</p>
      ) : null}
      <ul className="app-stack app-plain">
        {blocks.map((x) => {
          const when = describeBusy(x, session.timeZone);
          return (
            <li key={x.id} className="app-row">
              <span className="app-text">{when}</span>
              <Button
                variant="secondary"
                aria-label={fmt(S.busy.removeLabel, { when })}
                onClick={() => void b.remove(x)}
              >
                {S.busy.remove}
              </Button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
