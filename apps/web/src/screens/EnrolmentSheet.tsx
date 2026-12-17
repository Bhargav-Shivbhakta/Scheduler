import type { OpenExam } from '../api/types';
import { fmt, S } from '../copy';
import { Sheet } from '../app/Sheet';
import { Button } from '../ds';

/** Asked the first time a worker claims for a course in a term (P-42). */
// @rule R-UX-040
export function EnrolmentSheet(props: {
  readonly exam: OpenExam;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <Sheet title={fmt(S.enrol.title, { course: props.exam.courseCode })} onClose={props.onCancel}>
      <p className="app-text">{S.enrol.body}</p>
      <Button block onClick={props.onConfirm}>
        {S.enrol.confirm}
      </Button>
      <Button variant="secondary" block onClick={props.onCancel}>
        {S.enrol.cancel}
      </Button>
    </Sheet>
  );
}
