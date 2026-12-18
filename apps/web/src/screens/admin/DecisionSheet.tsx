import type { OverCapRow } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import type { ApiError } from '../../api/errors';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { adminMessage } from './admin-errors';
import { blockerOf, blockerText, useTick } from './admin-model';
import { ErrorView, Skeleton, useAdmin } from './parts';
import { Approve, Decline, Numbers } from './DecisionBlocks';

function useDecide(row: OverCapRow, onDone: () => void, reloadItem: () => void) {
  const { api, session } = useApp();
  const act = useAction();
  const decide = (
    decision: Parameters<typeof api.call<'overcap.decide'>>[1]['decision'],
    version: number,
  ) =>
    void act.run(async () => {
      try {
        await api.call('overcap.decide', { requestPath: row.requestPath, decision, version });
        onDone();
      } catch (e) {
        // A second coordinator's choice or a new version: reload, and keep this choice for review.
        reloadItem();
        throw e;
      }
    });
  return { act, decide, tz: session.timeZone };
}

function Problems(props: {
  readonly row: OverCapRow;
  readonly error: ApiError | undefined;
  readonly expired: boolean;
}) {
  const { zone } = useAdmin();
  const err = props.error;
  return (
    <>
      {props.row.otherCampusJob === 'yes' ? <p className="app-text">{S.admin.otherJob}</p> : null}
      {props.expired ? <Notice kind="error">{S.admin.overcap.expired}</Notice> : null}
      {err === undefined ? null : (
        <Notice kind="error">{adminMessage(err, 'overcap', { tz: zone })}</Notice>
      )}
      {err?.code === 'VERSION_CONFLICT' ? (
        <p className="app-muted">{S.admin.overcap.kept}</p>
      ) : null}
    </>
  );
}

/** The sheet's one state: the request as read now, what blocks a decision, and why. */
function useSheet(props: { readonly row: OverCapRow; readonly onDone: () => void }) {
  const { api, now } = useApp();
  const online = useOnline();
  useTick(5_000);
  const item = useLoad(
    () => api.call('overcap.get', { requestPath: props.row.requestPath }),
    props.row.id,
  );
  const row = item.data ?? props.row;
  const { act, decide } = useDecide(row, props.onDone, item.reload);
  const blocker = blockerOf({
    expiresAt: row.expiresAt,
    state: row.state,
    now: now(),
    loading: item.loading,
    online,
    busy: act.busy,
  });
  return { item, row, act, decide, blocker };
}

/** A2: the numbers in a sentence; Approve needs the confirmation, Decline a fixed reason; never the coordinator's own request. */
export function DecisionSheet(props: {
  readonly row: OverCapRow;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { item, row, act, decide, blocker } = useSheet(props);
  const expired = blocker === 'expired';
  const block = { row, decide, disabled: blocker !== null, busy: act.busy };
  const why = blockerText(blocker);
  return (
    <Sheet title={S.admin.overcap.sheetTitle} onClose={props.onClose}>
      {item.error === undefined || item.data !== undefined ? null : (
        <ErrorView error={item.error} onRetry={item.reload} ctx="overcap" />
      )}
      {item.loading && item.data === undefined ? <Skeleton /> : null}
      <Numbers row={row} />
      <Problems row={row} error={act.error} expired={expired} />
      {why === null || expired ? null : <p className="app-muted">{why}</p>}
      {row.needsOtherCoordinator ? (
        <p className="app-text">{S.admin.overcap.ownRequest}</p>
      ) : (
        <>
          <Approve {...block} />
          <Decline {...block} />
        </>
      )}
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.overcap.cancel}
      </Button>
    </Sheet>
  );
}
