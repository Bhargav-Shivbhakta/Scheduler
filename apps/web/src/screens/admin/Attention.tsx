import { useState } from 'react';
import type { AttentionItem } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { formatDate } from '../../time';
import { openSince, SHAPES } from './attention-model';
import { LoadState, Pager, useAdmin, useUnit } from './parts';

function Row({ item }: { readonly item: AttentionItem }) {
  const { now } = useApp();
  const { zone } = useAdmin();
  const shape = SHAPES[item.kind];
  const since = openSince(item.createdAt, now(), zone);
  return (
    <li className="app-card app-stack">
      <h3 className="sc-heading">{S.admin.attention.kinds[shape.label]}</h3>
      {item.examTitle === null || item.examStartsAt === null ? null : (
        <p className="app-text">
          {fmt(S.admin.attention.examLine, {
            exam: item.examTitle,
            date: formatDate(item.examStartsAt, zone),
          })}
        </p>
      )}
      {item.displayName === null ? null : <p className="app-text">{item.displayName}</p>}
      {since === null ? null : <p className="app-muted">{since}</p>}
      <a className="app-link" href={shape.href}>
        {S.admin.attention.actions[shape.action]}
      </a>
    </li>
  );
}

/** A5: what the nightly check could not settle. Each action opens the record, where the decision is made; items clear when the fault does (T2-015). */
export function Attention() {
  const { api } = useApp();
  const { unit, unitPath, picker } = useUnit();
  const [page, setPage] = useState(0);
  const load = useLoad(
    () => api.call('health.attention', { unitPath, page }),
    `${unitPath}:${page}`,
  );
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
                <Row key={i.itemPath} item={i} />
              ))}
            </ul>
            <Pager page={page} next={d.nextPage} onPage={setPage} />
          </>
        )}
      </LoadState>
    </div>
  );
}
