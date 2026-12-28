import type { OpenExam } from '../api/types';
import { S } from '../copy';
import { ExamCard } from './ExamCard';

interface Props {
  readonly exams: readonly OpenExam[];
  readonly tz: string;
  readonly busyPath: string | null;
  readonly deepLink: boolean;
  readonly onClaim: (exam: OpenExam) => void;
  readonly onHold: ((exam: OpenExam) => void) | undefined;
}

// @rule R-UX-016
export function ExamList({ exams, tz, busyPath, deepLink, onClaim, onHold }: Props) {
  if (exams.length === 0 && !deepLink) return <p className="app-text">{S.exams.empty}</p>;
  return (
    <>
      {deepLink ? (
        <a className="app-link" href="#/exams">
          {S.exams.back}
        </a>
      ) : (
        <p className="app-muted">{S.exams.intro}</p>
      )}
      {exams.length === 0 ? <p className="app-text">{S.exams.notFound}</p> : null}
      {exams.map((e) => (
        <ExamCard
          key={e.eventPath}
          exam={e}
          tz={tz}
          busy={busyPath === e.eventPath}
          onClaim={onClaim}
          onHold={onHold}
        />
      ))}
    </>
  );
}

export function SimilarExams(props: Omit<Props, 'deepLink' | 'onHold'>) {
  return (
    <section className="app-stack" aria-labelledby="similar-h">
      <h2 className="sc-heading" id="similar-h">
        {props.exams.length === 0 ? S.exams.similarNone : S.exams.similarTitle}
      </h2>
      {props.exams.map((e) => (
        <ExamCard
          key={e.eventPath}
          exam={e}
          tz={props.tz}
          busy={props.busyPath === e.eventPath}
          onClaim={props.onClaim}
        />
      ))}
    </section>
  );
}
