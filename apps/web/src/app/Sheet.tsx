import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { GlassSurface } from '../ds';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside the sheet: the last control wraps to the first and the other way round. */
export function trapTab(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) return;
  const here = document.activeElement;
  if (event.shiftKey && (here === first || here === event.currentTarget.querySelector('h2'))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && here === last) {
    event.preventDefault();
    first.focus();
  }
}

/** The same control after the screen drew it again (the card replaced its buttons). */
function sameControl(trigger: HTMLElement): HTMLElement | null {
  const label = trigger.getAttribute('aria-label') ?? trigger.textContent;
  if (label === null || label === '') return null;
  const all = Array.from(document.querySelectorAll<HTMLElement>('button, a[href]'));
  return all.find((el) => (el.getAttribute('aria-label') ?? el.textContent) === label) ?? null;
}

/** Where focus goes when the trigger is gone (a dropped slot, a finished claim). */
function giveBack(trigger: Element | null, label: HTMLElement | null): void {
  const target = trigger instanceof HTMLElement && trigger.isConnected ? trigger : (label ?? null);
  if (target !== null) {
    target.focus();
    return;
  }
  document.querySelector<HTMLElement>('main')?.focus();
}

/**
 * The one frame for every sheet (T-57). The chrome is glass; the content sits on a solid surface
 * so no form is ever behind blur (R-UX-017). Focus moves to the title when the sheet opens, so a
 * screen reader announces it; Tab stays inside; Escape closes; focus returns to the trigger.
 */
// @rule R-UX-046
// @rule R-UX-047
export function Sheet(props: {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // Read while drawing, before the screen removes the control that was tapped.
  const [trigger] = useState(() => document.activeElement);
  useEffect(() => {
    heading.current?.focus();
    const control = trigger instanceof HTMLElement ? trigger : null;
    return () => giveBack(trigger, control === null ? null : sameControl(control));
  }, []);
  return (
    <GlassSurface
      as="section"
      strength="strong"
      className="app-pad app-stack app-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        if (e.key === 'Escape') props.onClose();
        else trapTab(e);
      }}
    >
      <h2 className="sc-heading app-sheet__title" id={id} ref={heading} tabIndex={-1}>
        {props.title}
      </h2>
      <div className="app-sheet__body app-stack">{props.children}</div>
    </GlassSurface>
  );
}
