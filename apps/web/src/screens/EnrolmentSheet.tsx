import type { OpenExam } from '../api/types';
import { fmt, S } from '../copy';
import { Button, GlassSurface } from '../ds';

/** Asked the first time a worker claims for a course in a term (P-42). */
export function EnrolmentSheet(props: {
  readonly exam: OpenExam;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <GlassSurface
      as="section"
      strength="strong"
      className="app-pad app-stack"
      aria-labelledby="enrol-h"
    >
      <h2 className="sc-heading" id="enrol-h">
        {fmt(S.enrol.title, { course: props.exam.courseCode })}
      </h2>
      <p className="app-text">{S.enrol.body}</p>
      <Button block onClick={props.onConfirm}>
        {S.enrol.confirm}
      </Button>
      <Button variant="secondary" block onClick={props.onCancel}>
        {S.enrol.cancel}
      </Button>
    </GlassSurface>
  );
}
