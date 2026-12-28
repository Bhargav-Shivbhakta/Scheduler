import { useState } from 'react';
import { toApiError } from '../api/errors';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, GlassSurface, NavBar } from '../ds';
import { type NoticeVars, TRIAL_NOTICE_VERSION } from './trial-notice-model';

interface Props {
  readonly vars: NoticeVars | undefined;
  readonly agree: (version: string) => Promise<unknown>;
  readonly onAgreed: () => void;
  /** "Not now": signs the person out. */
  readonly onDecline: () => void;
}

type Block = (typeof S.trial.notice.blocks)[number];

function Bullets({ items }: { readonly items: readonly string[] }) {
  return (
    <ul className="app-list">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

function Plain({ type, text }: { readonly type: string; readonly text: string }) {
  return type === 'h' ? <h2 className="sc-heading">{text}</h2> : <p className="app-text">{text}</p>;
}

/** The notice's blocks in order, with each run of bullets in one list. */
export function Blocks({
  blocks,
  vars,
}: {
  readonly blocks: readonly Block[];
  readonly vars: NoticeVars;
}) {
  const out: React.ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length > 0) out.push(<Bullets key={`l${out.length}`} items={items} />);
    items = [];
  };
  for (const b of blocks) {
    const text = fmt(b.text, vars as unknown as Record<string, string | number>);
    if (b.type === 'li') items.push(text);
    else {
      flush();
      out.push(<Plain key={`${b.type}${out.length}`} type={b.type} text={text} />);
    }
  }
  flush();
  return <>{out}</>;
}

function NotSetUp({ onDecline }: { readonly onDecline: () => void }) {
  return (
    <>
      <NavBar title={S.trial.noticeTitle} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <Notice kind="error">{S.trial.notSetUp}</Notice>
          <Button block variant="secondary" onClick={onDecline}>
            {S.signin.signOut}
          </Button>
        </div>
      </main>
    </>
  );
}

/**
 * The trial notice and agreement (T2-017 §1, L3-2 (g)): a full screen before the dashboard, word
 * for word from the approved copy. "I agree to take part" records the version; "Not now" signs
 * out. The server refuses every other call until the current version is agreed (R-ACC-020).
 */
// @rule R-ACC-020
export function TrialNotice({ vars, agree, onAgreed, onDecline }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [first, ...rest] = S.trial.notice.blocks;
  if (vars === undefined || first === undefined) return <NotSetUp onDecline={onDecline} />;
  const submit = () => {
    setBusy(true);
    setError(undefined);
    agree(TRIAL_NOTICE_VERSION)
      .then(onAgreed)
      .catch((e: unknown) => setError(toApiError(e).message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <NavBar title={first.text} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <GlassSurface as="section" strength="strong" className="app-pad app-stack">
            <Blocks blocks={rest} vars={vars} />
          </GlassSurface>
          {error === undefined ? null : <Notice kind="error">{error}</Notice>}
          <Button block disabled={busy} onClick={submit}>
            {S.trial.notice.agree}
          </Button>
          <Button block variant="secondary" disabled={busy} onClick={onDecline}>
            {S.trial.notice.notNow}
          </Button>
        </div>
      </main>
    </>
  );
}
