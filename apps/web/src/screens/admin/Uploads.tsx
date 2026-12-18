import { useState } from 'react';
import type { ImportKind, ImportRefusal } from '../../api/types';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { ApiError } from '../../api/errors';
import { adminMessage } from './admin-errors';
import { tooLarge } from './import-model';
import { ImportReview } from './ImportReview';
import { MapColumns } from './MapColumns';
import { useAdmin, useUnit } from './parts';

const KINDS: readonly ImportKind[] = ['schedule', 'enrollment', 'roster'];

interface Job {
  readonly importId: string;
  readonly kind: ImportKind;
}

function FilePick(props: {
  readonly label: string;
  readonly help?: string;
  readonly onFile: (f: File | undefined) => void;
}) {
  return (
    <label className="app-field">
      <span>{props.label}</span>
      {props.help === undefined ? null : <span className="app-muted">{props.help}</span>}
      <input type="file" accept=".csv,.xlsx" onChange={(e) => props.onFile(e.target.files?.[0])} />
    </label>
  );
}

interface ChooseProps {
  readonly kind: ImportKind | '';
  readonly onKind: (k: ImportKind) => void;
  readonly onFile: (f: File | undefined) => void;
  readonly file: File | undefined;
  readonly onHosts: (f: File | undefined) => void;
  readonly mapping: Readonly<Record<string, string>>;
  readonly onMapping: (m: Record<string, string>) => void;
}

/** What to upload: the kind, the file, the column choices and, for a schedule, the faculty file. */
function Files(props: ChooseProps) {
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
      <FilePick label={S.admin.import.choose} onFile={props.onFile} />
      {props.kind === '' ? null : (
        <MapColumns
          kind={props.kind}
          file={props.file}
          chosen={props.mapping}
          onChange={props.onMapping}
        />
      )}
      {props.kind === 'schedule' ? (
        <FilePick
          label={S.admin.import.hostsFile}
          help={S.admin.import.hostsFileHelp}
          onFile={props.onHosts}
        />
      ) : null}
    </>
  );
}

function Choose(
  props: ChooseProps & {
    readonly refusal: ImportRefusal | undefined;
    readonly ready: boolean;
    readonly act: ReturnType<typeof useAction>;
    readonly onStart: () => void;
  },
) {
  const { zone } = useAdmin();
  const online = useOnline();
  const { act } = props;
  return (
    <>
      <Files {...props} />
      {props.refusal === undefined ? null : (
        <Notice kind="error">{S.admin.import.refusedBody}</Notice>
      )}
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

interface Picked {
  readonly kind: ImportKind | '';
  readonly file: File | undefined;
  readonly hosts: File | undefined;
  readonly mapping: Readonly<Record<string, string>>;
}

const formatOf = (f: File): 'csv' | 'xlsx' =>
  f.name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv';

/** Sends each file to its one-time address, then starts the import with the term, the mapping and the faculty file. */
function useStart(unitPath: string, picked: Picked) {
  const { api } = useApp();
  const { termId } = useAdmin();
  const act = useAction();
  const [job, setJob] = useState<Job | undefined>(undefined);
  const [refusal, setRefusal] = useState<ImportRefusal | undefined>(undefined);
  const send = async (f: File): Promise<string> => {
    const target = await api.call('imports.uploadUrl', { unitPath, format: formatOf(f) });
    if (tooLarge(f.size, target.maxBytes)) throw new ApiError('FILE_TOO_LARGE');
    await api.upload(target.url, f, target.contentType);
    return target.fileRef;
  };
  const start = () =>
    void act.run(async () => {
      const { kind, file, hosts, mapping } = picked;
      if (kind === '' || file === undefined || termId === undefined) return;
      setRefusal(undefined);
      const fileRef = await send(file);
      const hostsFileRef =
        kind === 'schedule' && hosts !== undefined ? await send(hosts) : undefined;
      const r = await api.call('imports.start', {
        unitPath,
        kind,
        fileRef,
        termId,
        ...(hostsFileRef === undefined ? {} : { hostsFileRef }),
        ...(Object.keys(mapping).length === 0 ? {} : { mapping }),
      });
      if (r.status === 'refused') setRefusal(r.refusal ?? undefined);
      else setJob({ importId: r.importId, kind });
    });
  return { act, job, refusal, start, hasTerm: termId !== undefined };
}

/** A9: upload, check, review and save. Never in a trial org, even by address (L3-1); demo orgs take generated files only. */
export function Uploads() {
  const { trial, demo, orgId } = useAdmin();
  const { unitPath, unit, picker } = useUnit();
  const [picked, setPicked] = useState<Picked>({
    kind: '',
    file: undefined,
    hosts: undefined,
    mapping: {},
  });
  const { act, job, refusal, start, hasTerm } = useStart(unitPath, picked);
  if (trial) return <p className="app-text">{S.admin.import.trialOff}</p>;
  return (
    <div className="app-stack">
      {picker}
      {demo ? <Notice kind="info">{S.admin.import.demo}</Notice> : null}
      <h2 className="sc-heading">{unit?.name}</h2>
      {job !== undefined ? (
        <ImportReview unitPath={unitPath} importId={job.importId} kind={job.kind} orgId={orgId} />
      ) : (
        <Choose
          kind={picked.kind}
          onKind={(kind) => setPicked({ ...picked, kind, mapping: {} })}
          onFile={(file) => setPicked({ ...picked, file, mapping: {} })}
          file={picked.file}
          onHosts={(hosts) => setPicked({ ...picked, hosts })}
          mapping={picked.mapping}
          onMapping={(mapping) => setPicked({ ...picked, mapping })}
          refusal={refusal}
          ready={picked.kind !== '' && picked.file !== undefined && hasTerm}
          act={act}
          onStart={start}
        />
      )}
    </div>
  );
}
