import { useState } from 'react';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction, useLoad, type Loaded } from '../../app/hooks';
import type { AdminContracts2, ImportFix, ImportIssue } from '../../api/types';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button, TextField } from '../../ds';
import { adminMessage } from './admin-errors';
import { ImportIssues } from './ImportIssues';
import { ImportProgress } from './ImportProgress';
import { Attest, Hosts, Removals, type ImportProps as Props } from './ImportPreviews';
import { canCommit } from './import-model';
import { LoadState, useAdmin } from './parts';

interface Confirm {
  readonly attested: boolean;
  readonly typed: string;
  readonly typedAdd: string;
  readonly second: boolean;
}

type Phase = 'review' | 'committing' | 'committed';

function useCommit(props: Props, c: Confirm) {
  const { api } = useApp();
  const act = useAction();
  const [state, setState] = useState<Phase>('review');
  const roster = props.kind === 'roster';
  const path = `orgs/${props.orgId}/imports/${props.importId}`;
  const input = {
    unitPath: props.unitPath,
    importId: props.importId,
    ...(roster
      ? {
          attestStudentEmployees: c.attested,
          confirmRemovals: Number(c.typed || 0),
          confirmRemovalsAgain: c.second,
          confirmAdditions: Number(c.typedAdd || 0),
        }
      : {}),
  };
  const commit = () =>
    void act.run(async () => {
      try {
        setState((await api.call('imports.commit', input)).status);
      } catch (e) {
        // A dropped connection: ask the server where the commit stands instead of guessing (IM-10).
        const s = await api.call('imports.get', { jobPath: path }).catch(() => undefined);
        if (s === undefined || s.status === 'review') throw e;
        setState(s.status === 'committed' ? 'committed' : 'committing');
      }
    });
  return { act, commit, state, setState, path };
}

function IssuesPart(
  props: Props & { readonly load: Loaded<AdminContracts2['imports.issues']['out']> },
) {
  const { api } = useApp();
  const online = useOnline();
  const fixing = useAction();
  const fix = (issue: ImportIssue, how: ImportFix) =>
    void fixing.run(async () => {
      await api.call('imports.fix', {
        unitPath: props.unitPath,
        importId: props.importId,
        issueId: issue.id,
        fix: how,
      });
      props.load.reload();
    });
  return (
    <LoadState load={props.load} empty={() => null}>
      {(i) => (
        <>
          <p className="app-text">
            {fmt(S.admin.import.counts, { rows: i.counts.rows, staged: i.counts.staged })}
          </p>
          <h3 className="sc-heading">{S.admin.import.issuesTitle}</h3>
          <ImportIssues
            issues={i.issues}
            kind={props.kind}
            busy={fixing.busy || !online}
            onFix={fix}
          />
        </>
      )}
    </LoadState>
  );
}

type Removals = AdminContracts2['imports.previewRemovals']['out'];

function commitInput(
  open: number,
  roster: boolean,
  c: Confirm,
  removals: Removals | undefined,
  additions: number,
) {
  return {
    open,
    roster,
    attested: c.attested,
    removals: removals?.count ?? 0,
    typedRemovals: c.typed,
    needsSecond: removals?.needsSecondConfirmation ?? false,
    second: c.second,
    additions,
    typedAdditions: c.typedAdd,
  };
}

function Finish(props: {
  readonly state: Phase;
  readonly path: string;
  readonly staged: number;
  readonly onDone: () => void;
}) {
  if (props.state === 'committed')
    return <Notice kind="ok">{fmt(S.admin.import.done, { n: props.staged })}</Notice>;
  return <ImportProgress jobPath={props.path} onDone={props.onDone} />;
}

function Roster(
  props: Props & {
    readonly c: Confirm;
    readonly set: (c: Confirm) => void;
    readonly additions: number;
  },
) {
  const { c, set } = props;
  return (
    <>
      <Removals
        {...props}
        typed={c.typed}
        onTyped={(typed) => set({ ...c, typed })}
        second={c.second}
        onSecond={(second) => set({ ...c, second })}
      />
      {props.additions > 20 ? (
        <TextField
          label={fmt(S.admin.import.typeCount, { n: props.additions })}
          inputMode="numeric"
          autoComplete="off"
          value={c.typedAdd}
          onChange={(e) => set({ ...c, typedAdd: e.target.value })}
        />
      ) : null}
      <Attest value={c.attested} onChange={(attested) => set({ ...c, attested })} />
    </>
  );
}

/** Review, previews, attestation, typed counts and commit of one import (A9). Every confirmation is asked before the button works. */
export function ImportReview(props: Props) {
  const { api } = useApp();
  const { zone } = useAdmin();
  const online = useOnline();
  const [c, set] = useState<Confirm>({ attested: false, typed: '', typedAdd: '', second: false });
  const { act, commit, state, setState, path } = useCommit(props, c);
  const ids = { unitPath: props.unitPath, importId: props.importId };
  const load = useLoad(() => api.call('imports.issues', ids), props.importId);
  const removals = useLoad(() => api.call('imports.previewRemovals', ids), `${props.importId}-n`);
  const d = load.data;
  const additions = d?.counts.people ?? 0;
  const roster = props.kind === 'roster';
  const ok = d !== undefined && canCommit(commitInput(d.open, roster, c, removals.data, additions));
  if (state !== 'review')
    return (
      <Finish
        state={state}
        path={path}
        staged={d?.counts.staged ?? 0}
        onDone={() => setState('committed')}
      />
    );
  return (
    <div className="app-stack">
      <IssuesPart {...props} load={load} />
      {props.kind === 'schedule' ? <Hosts {...props} /> : null}
      {roster ? <Roster {...props} c={c} set={set} additions={additions} /> : null}
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
      {ok ? null : <p className="app-muted">{S.admin.import.commitNeeds}</p>}
      <Button disabled={!ok || act.busy || !online} onClick={commit}>
        {act.busy ? S.admin.import.committing : S.admin.import.commit}
      </Button>
    </div>
  );
}
