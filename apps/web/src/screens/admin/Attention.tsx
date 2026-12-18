import { useState } from 'react';
import type { AttentionItem, AttentionKind } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { adminMessage } from './admin-errors';
import { dueText } from './admin-model';
import { LoadState, Pager, useAdmin, useUnit } from './parts';

/** The fixed action each kind of item offers; the two that are decided elsewhere link to Requests (P-63). */
export const ATTENTION_ACTION: Readonly<Record<AttentionKind, string>> = {
  checkin_review: 'review',
  not_run: 'confirm_not_run',
  mismatch: 'review',
  contest: 'correct',
  over_cap: 'open',
  walkin: 'open',
};

function Row({ item, reload }: { readonly item: AttentionItem; readonly reload: () => void }) {
  const { api, now } = useApp();
  const { zone } = useAdmin();
  const online = useOnline();
  const act = useAction();
  const due = dueText(item.dueAt, now(), zone);
  const action = ATTENTION_ACTION[item.kind];
  const resolve = () =>
    void act.run(async () => {
      await api.call('attention.resolve', { itemPath: item.itemPath, action });
      reload();
    });
  return (
    <li className="app-card app-stack">
      <h3 className="sc-heading">{S.admin.attention.kinds[item.kind]}</h3>
      {due === null ? null : <p className="app-text">{due}</p>}
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
      {action === 'open' ? (
        <a className="app-link" href="#/admin/requests">
          {S.admin.attention.actions[item.kind]}
        </a>
      ) : (
        <Button variant="secondary" disabled={act.busy || !online} onClick={resolve}>
          {act.busy ? S.admin.state.saving : S.admin.attention.actions[item.kind]}
        </Button>
      )}
    </li>
  );
}

/** A5: the things the nightly check would not decide, each with its due date and one action. */
export function Attention() {
  const { api } = useApp();
  const { unit, unitPath, picker } = useUnit();
  const [page, setPage] = useState(0);
  const load = useLoad(() => api.call('attention.list', { unitPath, page }), `${unitPath}:${page}`);
  return (
    <div className="app-stack">
      {picker}
      <p className="app-muted">{S.admin.attention.intro}</p>
      <h2 className="sc-heading">{unit?.name}</h2>
      <LoadState load={load} empty={(d) => (d.items.length === 0 ? S.admin.attention.empty : null)}>
        {(d) => (
          <>
            <ul className="app-stack app-plain">
              {d.items.map((i) => (
                <Row key={i.itemPath} item={i} reload={load.reload} />
              ))}
            </ul>
            <Pager page={page} next={d.nextPage} onPage={setPage} />
          </>
        )}
      </LoadState>
    </div>
  );
}
