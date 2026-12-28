import { fmt, S } from '../copy';
import { Sheet } from '../app/Sheet';
import { Button } from '../ds';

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
    <Sheet title={fmt(S.slots.confirmTitle, { title })} onClose={onCancel}>
      <p className="app-text">{S.slots.confirmBody}</p>
      {/* T-55: while P-30 is off a late drop changes no score, rank, claim order or eligibility, so the
          sentence below says only what the spot does and that other claims are unaffected (Legal C-7). */}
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
    </Sheet>
  );
}
