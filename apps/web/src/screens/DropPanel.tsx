import { fmt, S } from '../copy';
import { Button, GlassSurface } from '../ds';

interface Props {
  readonly title: string;
  readonly late: boolean;
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** One confirmation that says what will happen, including the late-drop warning (R-UX-009). */
// @rule R-UX-009
export function DropPanel({ title, late, busy, onConfirm, onCancel }: Props) {
  return (
    <GlassSurface
      strength="strong"
      className="app-pad app-stack"
      role="group"
      aria-label={fmt(S.slots.confirmTitle, { title })}
    >
      <p className="sc-heading">{fmt(S.slots.confirmTitle, { title })}</p>
      <p className="app-text">{S.slots.confirmBody}</p>
      {late ? (
        <p className="app-text">
          <strong>{S.slots.late}</strong>
        </p>
      ) : null}
      <Button variant="destructive" block disabled={busy} onClick={onConfirm}>
        {busy ? S.app.saving : S.slots.confirm}
      </Button>
      <Button variant="secondary" block onClick={onCancel}>
        {S.slots.cancel}
      </Button>
    </GlassSurface>
  );
}
