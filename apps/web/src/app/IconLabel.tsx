import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** An icon always paired with its word, on one line. */
export function IconLabel({
  icon,
  children,
}: {
  readonly icon: IconName;
  readonly children: ReactNode;
}) {
  return (
    <span className="app-iconlabel">
      <Icon name={icon} />
      <span>{children}</span>
    </span>
  );
}
