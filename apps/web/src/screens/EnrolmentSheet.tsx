import { Sheet } from '../app/Sheet';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button } from '../ds';

/** Asked the first time a worker claims for a course in a term (P-42), and from a walk-in's notice. */
// @rule R-UX-040
export function EnrolmentSheet(props: {
  readonly title: string;
  readonly confirmLabel: string;
  readonly busy?: boolean;
  readonly error?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <Sheet title={props.title} onClose={props.onCancel}>
      <p className="app-text">{S.enrol.body}</p>
      {props.error === undefined ? null : <Notice kind="error">{props.error}</Notice>}
      <Button block disabled={props.busy === true} onClick={props.onConfirm}>
        {props.confirmLabel}
      </Button>
      <Button variant="secondary" block onClick={props.onCancel}>
        {S.enrol.cancel}
      </Button>
    </Sheet>
  );
}
