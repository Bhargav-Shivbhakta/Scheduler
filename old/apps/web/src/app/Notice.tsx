import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type NoticeKind = 'error' | 'ok' | 'info';

/** A full-sentence message. Errors are announced at once; the rest politely. */
export function Notice({
  kind,
  children,
}: {
  readonly kind: NoticeKind;
  readonly children: ReactNode;
}) {
  const modifier = kind === 'info' ? '' : ` app-notice--${kind}`;
  const icon = kind === 'error' ? 'alert' : kind === 'ok' ? 'check' : 'info';
  return (
    <p className={`app-notice${modifier}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}
