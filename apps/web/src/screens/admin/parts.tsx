import { useState, type ReactNode } from 'react';
import type { ApiError } from '../../api/errors';
import type { Unit } from '../../api/types';
import { unitPathOf } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import type { Loaded } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { adminMessage, type ErrorContext } from './admin-errors';

/** What the signed-in coordinator or admin is allowed to see: the organization, its kind and their departments. */
export function useAdmin() {
  const { session } = useApp();
  const a = session.admin;
  return {
    orgId: a?.orgId ?? '',
    orgKind: a?.orgKind ?? 'live',
    trial: a?.orgKind === 'trial',
    demo: a?.orgKind === 'demo',
    units: a?.units ?? [],
    zone: session.timeZone,
    trialEndsOn: a?.trialEndsOn,
    termId: a?.termId ?? undefined,
  };
}

export function Skeleton() {
  return (
    <div className="app-skeleton" aria-busy="true">
      <p className="app-muted">{S.app.loading}</p>
      <span aria-hidden="true" />
      <span aria-hidden="true" />
      <span aria-hidden="true" />
    </div>
  );
}

/** Permission denied: one sentence, a way home, and never who does manage the department (R-UX-082). */
export function Denied() {
  return (
    <section className="app-stack" aria-labelledby="denied-h">
      <h2 className="sc-heading" id="denied-h">
        {S.admin.state.denied}
      </h2>
      <a className="app-link" href="#/">
        {S.admin.state.deniedHome}
      </a>
    </section>
  );
}

export function ErrorView(props: {
  readonly error: ApiError;
  readonly onRetry: () => void;
  readonly ctx?: ErrorContext;
  readonly unit?: string;
}) {
  const { zone } = useAdmin();
  const vars = props.unit === undefined ? { tz: zone } : { tz: zone, unit: props.unit };
  return (
    <div className="app-stack">
      <Notice kind="error">{adminMessage(props.error, props.ctx ?? 'default', vars)}</Notice>
      <Button variant="secondary" onClick={props.onRetry}>
        {S.admin.state.retry}
      </Button>
    </div>
  );
}

/** The five states of a screen: loading, error, denied, empty and the data (R-UX-084). */
export function LoadState<T>(props: {
  readonly load: Loaded<T>;
  /** The empty sentence for this data, or null when there is something to show. */
  readonly empty: (data: T) => string | null;
  readonly children: (data: T) => ReactNode;
}) {
  const { data, error, reload } = props.load;
  if (error?.code === 'NOT_AUTHORIZED') return <Denied />;
  if (error !== undefined) return <ErrorView error={error} onRetry={reload} />;
  // A reload keeps the rows on screen, so an open row keeps its own state and message.
  if (data === undefined) return <Skeleton />;
  const none = props.empty(data);
  return none === null ? <>{props.children(data)}</> : <p className="app-text">{none}</p>;
}

/** Offline: every write is disabled and this sentence says why. */
export function OfflineNote() {
  return useOnline() ? null : <Notice kind="error">{S.admin.state.offline}</Notice>;
}

/** The department a coordinator is looking at; two or more departments get a picker, never a combined view (WS-13). */
export function useUnit(): { unit: Unit | undefined; unitPath: string; picker: ReactNode } {
  const { orgId, units } = useAdmin();
  const [id, setId] = useState(units[0]?.id ?? '');
  const unit = units.find((u) => u.id === id) ?? units[0];
  const picker =
    units.length < 2 ? null : (
      <label className="app-field">
        <span>{S.admin.state.unitPicker}</span>
        <select value={unit?.id ?? ''} onChange={(e) => setId(e.target.value)}>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
    );
  return { unit, unitPath: unitPathOf(orgId, unit?.id ?? ''), picker };
}

/** A real table: caption, column headers, and a label on each cell so a narrow screen stacks (R-UX-085). */
export function Table(props: {
  readonly caption: string;
  readonly head: readonly string[];
  readonly children: ReactNode;
}) {
  return (
    <div className="app-tablewrap" tabIndex={0} role="region" aria-label={props.caption}>
      <table className="app-table">
        <caption>{props.caption}</caption>
        <thead>
          <tr>
            {props.head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{props.children}</tbody>
      </table>
    </div>
  );
}

export function Pager(props: {
  readonly page: number;
  readonly next: number | null;
  readonly onPage: (n: number) => void;
}) {
  if (props.page === 0 && props.next === null) return null;
  return (
    <nav className="app-row" aria-label={S.admin.state.page.replace('{n}', String(props.page + 1))}>
      <Button
        variant="secondary"
        disabled={props.page === 0}
        onClick={() => props.onPage(props.page - 1)}
      >
        {S.admin.state.previous}
      </Button>
      <span className="app-muted">{S.admin.state.page.replace('{n}', String(props.page + 1))}</span>
      <Button
        variant="secondary"
        disabled={props.next === null}
        onClick={() => props.onPage(props.next ?? 0)}
      >
        {S.admin.state.next}
      </Button>
    </nav>
  );
}
