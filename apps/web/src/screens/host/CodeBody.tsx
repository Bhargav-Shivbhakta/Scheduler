import { useEffect, useRef, useState } from 'react';
import { fmt, S } from '../../copy';
import { Button, CheckInCode } from '../../ds';
import { spoken, type View } from './code-machine';
import { QrCode } from './QrCode';

/**
 * Says "New code" on every rotation and "Code expired" once; the countdown itself is never
 * spoken. The same words twice in a row are not announced by a screen reader, so every
 * announcement alternates a zero-width mark and each rotation is heard (R-UX-062).
 */
// @rule R-UX-062
function useLive(view: View): string {
  const [say, setSay] = useState({ text: '', n: 0 });
  const last = useRef<string | undefined>(undefined);
  const expired = useRef(false);
  const announce = (text: string) => setSay((s) => ({ text, n: s.n + 1 }));
  useEffect(() => {
    if (view.kind === 'code') {
      expired.current = false;
      if (last.current !== undefined && last.current !== view.code.value)
        announce(S.host.code.liveNew);
      last.current = view.code.value;
    } else if (view.kind === 'expired' && !expired.current) {
      expired.current = true;
      announce(S.host.code.liveExpired);
    }
  }, [view.kind === 'code' ? view.code.value : view.kind]);
  return say.n % 2 === 0 ? say.text : `${say.text}\u200B`;
}

export function Body(props: {
  readonly view: View;
  readonly name: string;
  readonly onRefresh: () => void;
  readonly online: boolean;
}) {
  const live = useLive(props.view);
  return (
    <div className={props.view.kind === 'code' ? 'app-stack' : 'app-solid app-stack'}>
      <div className="app-code-live" role="status" aria-live="polite">
        {live}
      </div>
      {props.view.kind === 'code' ? (
        <Digits view={props.view} name={props.name} />
      ) : (
        <NoCode {...props} view={props.view} />
      )}
    </div>
  );
}

function NoCode(props: {
  readonly view: Exclude<View, { kind: 'code' }>;
  readonly name: string;
  readonly onRefresh: () => void;
  readonly online: boolean;
}) {
  return (
    <>
      <h2 className="sc-heading">{fmt(S.host.code.title, { name: props.name })}</h2>
      <p className="app-text">
        {props.view.kind === 'refreshing' ? S.host.code.refreshing : S.host.code.expired}
      </p>
      {props.view.kind === 'expired' ? (
        <Button disabled={!props.online} onClick={props.onRefresh}>
          {S.host.code.refresh}
        </Button>
      ) : null}
    </>
  );
}

function Digits({
  view,
  name,
}: {
  readonly view: Extract<View, { kind: 'code' }>;
  readonly name: string;
}) {
  const { code, seconds, changing } = view;
  return (
    <>
      <CheckInCode
        isaName={name}
        code={code.value}
        secondsLeft={Math.min(seconds, 60)}
        label={fmt(S.host.code.title, { name })}
        digitsLabel={fmt(S.host.code.digits, { name, digits: spoken(code.value) })}
        timeText={changing ? S.host.code.changing : fmt(S.host.code.next, { n: seconds })}
      >
        <div className="app-code-pin">
          <QrCode value={code.qr} />
        </div>
      </CheckInCode>
      <p className="app-muted">{fmt(S.host.code.hint, { product: S.app.name })}</p>
    </>
  );
}
