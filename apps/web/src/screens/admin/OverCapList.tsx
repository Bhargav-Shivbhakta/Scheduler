import { useState } from 'react';
import type { OverCapRow } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { S } from '../../copy';
import { Button } from '../../ds';
import { mondayOfKey } from '../../api/week';
import { byExpiry, calendarDate, dueIn, hoursNumber, useTick } from './admin-model';
import { DecisionSheet } from './DecisionSheet';
import { LoadState, Pager, useAdmin } from './parts';
import { fmt } from '../../copy';

const reasonOf = (code: string): string =>
  (S.admin.overcap.reason as Readonly<Record<string, string>>)[code] ??
  S.admin.overcap.reason.other;

function Item({ row, onOpen }: { readonly row: OverCapRow; readonly onOpen: () => void }) {
  const { now } = useApp();
  useTick();
  const monday = mondayOfKey(row.weekKey);
  const expired = now() >= Date.parse(row.expiresAt);
  return (
    <li className="app-card app-stack">
      <h3 className="sc-heading">{row.examTitle ?? S.admin.overcap.section}</h3>
      <p className="app-text">{row.displayName ?? S.admin.overcap.section}</p>
      <p className="app-text">
        {monday === undefined
          ? row.weekKey
          : fmt(S.admin.overcap.week, { date: calendarDate(monday) })}
      </p>
      <p className="app-text">
        {fmt(S.admin.overcap.minutes, { n: `${hoursNumber(row.requestedMinutes)} h` })}
      </p>
      <p className="app-text">{reasonOf(row.reasonCode)}</p>
      {row.otherCampusJob === 'yes' ? <p className="app-text">{S.admin.otherJob}</p> : null}
      <p className="app-text">
        <strong>{expired ? S.admin.overcap.expired : dueIn(row.expiresAt, now())}</strong>
      </p>
      <Button
        variant="secondary"
        onClick={onOpen}
        aria-label={`${S.admin.overcap.open}: ${row.displayName ?? row.id}`}
      >
        {S.admin.overcap.open}
      </Button>
    </li>
  );
}

/** A1: pending requests, soonest expiry first. In a trial org the feature is off and only that sentence shows (L3-10). */
export function OverCapList({ unitPath }: { readonly unitPath: string }) {
  const { trial } = useAdmin();
  return trial ? (
    <section className="app-stack" aria-labelledby="oc-h">
      <h2 className="sc-heading" id="oc-h">
        {S.admin.overcap.section}
      </h2>
      <p className="app-text">{S.admin.overcap.trialOff}</p>
    </section>
  ) : (
    <Pending unitPath={unitPath} />
  );
}

/** Cursors seen so far: moving forward remembers the next one, moving back drops cursors. */
function pages(after: readonly string[], n: number, next: string | null): readonly string[] {
  return n > after.length ? [...after, next ?? ''] : after.slice(0, n);
}

function usePending(unitPath: string) {
  const { api } = useApp();
  const [after, setAfter] = useState<readonly string[]>([]);
  const cursor = after[after.length - 1];
  const input = {
    unitPath,
    state: 'pending',
    ...(cursor === undefined ? {} : { afterId: cursor }),
  } as const;
  const load = useLoad(() => api.call('overcap.list', input), `${unitPath}:${cursor ?? ''}`);
  return { after, setAfter, load };
}

function Pending(props: { readonly unitPath: string }) {
  const [open, setOpen] = useState<OverCapRow | undefined>(undefined);
  const { after, setAfter, load } = usePending(props.unitPath);
  const done = () => {
    setOpen(undefined);
    load.reload();
  };
  return (
    <section className="app-stack" aria-labelledby="oc-h">
      <h2 className="sc-heading" id="oc-h">
        {S.admin.overcap.section}
      </h2>
      <LoadState load={load} empty={(d) => (d.rows.length === 0 ? S.admin.overcap.empty : null)}>
        {(d) => (
          <>
            <ul className="app-stack app-plain">
              {byExpiry(d.rows).map((r) => (
                <Item key={r.id} row={r} onOpen={() => setOpen(r)} />
              ))}
            </ul>
            <Pager
              page={after.length}
              next={d.nextAfter === null ? null : after.length + 1}
              onPage={(n) => setAfter(pages(after, n, d.nextAfter))}
            />
          </>
        )}
      </LoadState>
      {open === undefined ? null : (
        <DecisionSheet row={open} onClose={() => setOpen(undefined)} onDone={done} />
      )}
    </section>
  );
}
