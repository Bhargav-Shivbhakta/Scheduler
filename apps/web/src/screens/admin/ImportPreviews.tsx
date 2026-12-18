import type { AdminContracts2, ImportKind } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { TextField } from '../../ds';
import { LoadState } from './parts';

export interface ImportProps {
  readonly unitPath: string;
  readonly importId: string;
  readonly kind: ImportKind;
  readonly orgId: string;
}

type RemovalView = AdminContracts2['imports.previewRemovals']['out'];

function Names({ names }: { readonly names: readonly (readonly [string, string])[] }) {
  return (
    <ul className="app-stack app-plain">
      {names.map(([id, name]) => (
        <li key={id} className="app-text">
          {name}
        </li>
      ))}
    </ul>
  );
}

function RemovalList(
  props: ImportProps & {
    readonly d: RemovalView;
    readonly typed: string;
    readonly onTyped: (v: string) => void;
    readonly second: boolean;
    readonly onSecond: (v: boolean) => void;
  },
) {
  const { d } = props;
  return (
    <section className="app-stack" aria-labelledby="rm-h">
      <h3 className="sc-heading" id="rm-h">
        {S.admin.import.removalsTitle}
      </h3>
      <Names names={d.people.map((p) => [p.personId, p.displayName] as const)} />
      <p className="app-text">{S.admin.import.removeBody}</p>
      <TextField
        label={fmt(S.admin.import.removeCount, { n: d.count })}
        inputMode="numeric"
        autoComplete="off"
        value={props.typed}
        onChange={(e) => props.onTyped(e.target.value)}
      />
      {d.needsSecondConfirmation ? (
        <label className="app-check">
          <input
            type="checkbox"
            checked={props.second}
            onChange={(e) => props.onSecond(e.target.checked)}
          />
          <span>{S.admin.import.second}</span>
        </label>
      ) : null}
    </section>
  );
}

export function Removals(
  props: ImportProps & {
    readonly typed: string;
    readonly onTyped: (v: string) => void;
    readonly second: boolean;
    readonly onSecond: (v: boolean) => void;
  },
) {
  const { api } = useApp();
  const load = useLoad(
    () =>
      api.call('imports.previewRemovals', { unitPath: props.unitPath, importId: props.importId }),
    props.importId,
  );
  return (
    <LoadState load={load} empty={() => null}>
      {(d) => (d.count === 0 ? null : <RemovalList d={d} {...props} />)}
    </LoadState>
  );
}

export function Hosts({ unitPath, importId }: ImportProps) {
  const { api } = useApp();
  const load = useLoad(() => api.call('imports.previewHosts', { unitPath, importId }), importId);
  return (
    <LoadState load={load} empty={(d) => (d.hosts.length === 0 ? '' : null)}>
      {(d) => (
        <section className="app-stack" aria-labelledby="hosts-h">
          <h3 className="sc-heading" id="hosts-h">
            {S.admin.import.hostsTitle}
          </h3>
          <ul className="app-stack app-plain">
            {d.hosts.map((h) => (
              <li key={`${h.email ?? ''}${h.name ?? ''}`} className="app-text">
                {fmt(S.admin.import.hostsLine, { name: h.email ?? h.name ?? '', n: h.sections })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </LoadState>
  );
}

export function Attest(props: {
  readonly value: boolean;
  readonly onChange: (v: boolean) => void;
}) {
  return (
    <label className="app-check">
      <input
        type="checkbox"
        checked={props.value}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span>{S.admin.import.rosterAttest}</span>
    </label>
  );
}
