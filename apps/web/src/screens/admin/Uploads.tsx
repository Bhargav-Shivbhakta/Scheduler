import { useState } from 'react';
import type { ImportKind } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { adminMessage } from './admin-errors';
import { ImportReview } from './ImportReview';
import { useAdmin, useUnit } from './parts';

const KINDS: readonly ImportKind[] = ['schedule', 'enrollment', 'roster', 'hosts'];

interface Job {
  readonly importId: string;
  readonly kind: ImportKind;
}

function Choose(props: {
  readonly kind: ImportKind | '';
  readonly onKind: (k: ImportKind) => void;
  readonly onFile: (f: File | undefined) => void;
  readonly ready: boolean;
  readonly act: ReturnType<typeof useAction>;
  readonly onStart: () => void;
}) {
  const { zone } = useAdmin();
  const online = useOnline();
  const { act } = props;
  return (
    <>
      <p className="app-muted">{S.admin.import.empty}</p>
      <Choice
        legend={S.admin.import.kindLegend}
        name="kind"
        value={props.kind}
        options={KINDS.map((k) => [k, S.admin.import.kinds[k]] as const)}
        onChange={props.onKind}
      />
      {props.kind === 'roster' ? <p className="app-muted">{S.admin.import.rosterAttest}</p> : null}
      <label className="app-field">
        <span>{S.admin.import.choose}</span>
        <input
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => props.onFile(e.target.files?.[0])}
        />
      </label>
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
      <Button disabled={!props.ready || act.busy || !online} onClick={props.onStart}>
        {act.busy ? S.admin.import.working : S.admin.import.start}
      </Button>
      {props.ready ? null : <p className="app-muted">{S.admin.import.commitNeeds}</p>}
    </>
  );
}

/** A9: upload, check, review and save. Never in a trial org, even by address (L3-1); demo orgs take generated files only. */
export function Uploads() {
  const { trial, demo, orgId } = useAdmin();
  const { api } = useApp();
  const { unitPath, unit, picker } = useUnit();
  const act = useAction();
  const [kind, setKind] = useState<ImportKind | ''>('');
  const [file, setFile] = useState<File | undefined>(undefined);
  const [job, setJob] = useState<Job | undefined>(undefined);
  if (trial) return <p className="app-text">{S.admin.import.trialOff}</p>;
  const start = () =>
    void act.run(async () => {
      if (kind === '' || file === undefined) return;
      const format = file.name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv';
      const target = await api.call('imports.uploadUrl', { unitPath, format });
      await api.upload(target.url, file, target.contentType);
      const r = await api.call('imports.start', { unitPath, kind, fileRef: target.fileRef });
      setJob({ importId: r.importId, kind });
    });
  return (
    <div className="app-stack">
      {picker}
      {demo ? <Notice kind="info">{S.admin.import.demo}</Notice> : null}
      <h2 className="sc-heading">{unit?.name}</h2>
      {job !== undefined ? (
        <ImportReview unitPath={unitPath} importId={job.importId} kind={job.kind} orgId={orgId} />
      ) : (
        <Choose
          kind={kind}
          onKind={setKind}
          onFile={setFile}
          ready={kind !== '' && file !== undefined}
          act={act}
          onStart={start}
        />
      )}
    </div>
  );
}
