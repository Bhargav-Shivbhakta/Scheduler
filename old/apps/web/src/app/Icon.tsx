import { ICONS, type IconName } from './icon-data';

export type { IconName };

/** A Lucide icon drawn with currentColor. Always sits next to a word, so it is hidden from readers. */
export function Icon({ name, size }: { readonly name: IconName; readonly size?: 20 | 24 }) {
  const cls = size === undefined ? 'sc-icon' : `sc-icon app-icon-${size}`;
  return (
    <svg className={cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICONS[name].map(([Tag, attrs], i) => (
        <Tag key={i} {...attrs} />
      ))}
    </svg>
  );
}
