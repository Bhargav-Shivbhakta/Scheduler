import { useState } from 'react';
import type { HostEvent } from '../../api/types';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button, TextField } from '../../ds';
import { hostErrorText } from './host-text';
import { HostError } from './YourTime';

export interface Person {
  readonly personId: string;
  readonly displayName: string;
}

function useSearch(eventPath: string) {
  const { api } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<readonly Person[] | undefined>(undefined);
  const action = useAction();
  const short = query.trim().length < 2;
  const search = async () => {
    const out = await action.run(() => api.walkInSearch(eventPath, query.trim()));
    if (out !== undefined) setResults(out.results);
  };
  return { query, setQuery, results, action, short, search };
}

/** Step 2: find the walk-in by name among the unit's active ISAs. Two letters at least. */
export function Step2(props: {
  readonly ev: HostEvent;
  readonly offline: boolean;
  readonly onPick: (p: Person) => void;
}) {
  const { session } = useApp();
  const { query, setQuery, results, action, short, search } = useSearch(props.ev.eventPath);
  return (
    <div className="app-stack">
      <p className="app-text">{fmt(S.host.walkin.step2, { unit: props.ev.unit.name })}</p>
      <TextField
        label={S.host.walkin.search}
        value={query}
        autoComplete="off"
        maxLength={40}
        error={query !== '' && short ? S.host.walkin.shortQuery : undefined}
        onChange={(e) => setQuery(e.target.value)}
      />
      {action.error === undefined ? null : (
        <HostError
          error={action.error}
          tz={session.timeZone}
          text={hostErrorText(action.error, session.timeZone, 'search')}
        />
      )}
      <Button block disabled={short || action.busy || props.offline} onClick={() => void search()}>
        {action.busy ? S.app.saving : S.host.walkin.searchButton}
      </Button>
      {results?.length === 0 ? (
        <p className="app-text">{fmt(S.host.walkin.noMatch, { unit: props.ev.unit.name })}</p>
      ) : null}
      {(results ?? []).map((p) => (
        <Button key={p.personId} variant="secondary" block onClick={() => props.onPick(p)}>
          {fmt(S.host.walkin.pick, { name: p.displayName })}
        </Button>
      ))}
    </div>
  );
}

/** Step 3: the photo-ID check, the required tick, and nothing else. No ID field exists (P-59). */
export function Step3(props: {
  readonly absent: Person;
  readonly walkIn: Person;
  readonly busy: boolean;
  readonly offline: boolean;
  readonly onConfirm: () => void;
}) {
  const [attested, setAttested] = useState(false);
  const names = { walkIn: props.walkIn.displayName, absent: props.absent.displayName };
  return (
    <div className="app-stack">
      <p className="app-text">{S.host.walkin.idCheck}</p>
      <label className="sc-check">
        <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
        <span>{fmt(S.host.walkin.attest, names)}</span>
      </label>
      <p className="app-text">{fmt(S.host.walkin.noId, names)}</p>
      {attested ? null : <p className="app-muted">{S.host.walkin.tickFirst}</p>}
      <Button
        block
        className="app-btn--wrap"
        disabled={!attested || props.busy || props.offline}
        onClick={props.onConfirm}
      >
        {props.busy ? S.app.saving : fmt(S.host.walkin.confirm, names)}
      </Button>
    </div>
  );
}
