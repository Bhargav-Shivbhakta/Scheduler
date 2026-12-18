import type { ApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { S } from '../../copy';
import { Button } from '../../ds';
import { hostErrorText } from './host-text';

/** Loading: a skeleton with a sentence, announced as busy. */
export function Loading({ what = S.host.state.loading }: { readonly what?: string }) {
  return (
    <div className="app-stack" aria-busy="true" role="status">
      <p className="app-text">{what}</p>
      <div className="app-skeleton" aria-hidden="true" />
      <div className="app-skeleton" aria-hidden="true" />
    </div>
  );
}

/** Error: the fixed sentence for the code, never the code itself, with "Try again". */
export function Failure(props: { readonly error: ApiError; readonly onRetry: () => void }) {
  const { session } = useApp();
  return (
    <div className="app-stack">
      <Notice kind="error">{hostErrorText(props.error, session.timeZone)}</Notice>
      <Button variant="secondary" onClick={props.onRetry}>
        {S.host.state.retry}
      </Button>
    </div>
  );
}

/** Permission denied: never says whose exam it is (S-states). */
export function Denied({ text = S.host.state.notYours }: { readonly text?: string }) {
  return (
    <div className="app-stack">
      <Notice kind="error">{text}</Notice>
      <a className="app-link" href="#/host">
        {S.host.state.home}
      </a>
    </div>
  );
}

/** Offline: the shell shows its banner; the screen adds its own line. */
export function OfflineLine({ text = S.host.state.offline }: { readonly text?: string }) {
  return <p className="app-muted">{text}</p>;
}
