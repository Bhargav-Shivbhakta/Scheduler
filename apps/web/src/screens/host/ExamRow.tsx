import type { HostEvent, HostOffering } from '../../api/types';
import { fmt, S } from '../../copy';
import { HostExamCard } from './HostExamCard';
import { noEditText, shortNotice } from './exam-rules';
import { eventIdOf } from './host-text';

export type Dialog =
  | { readonly kind: 'post'; readonly offering: HostOffering }
  | { readonly kind: 'change'; readonly offering: HostOffering; readonly ev: HostEvent }
  | { readonly kind: 'cancel'; readonly ev: HostEvent };

function rowActions(ev: HostEvent, offering: HostOffering, onAct: (d: Dialog) => void) {
  const make = (label: string, d: Dialog) => ({
    label,
    variant: 'secondary' as const,
    ariaLabel: `${label}: ${ev.title}`,
    onClick: () => onAct(d),
  });
  return [
    make(S.host.exams.change, { kind: 'change', offering, ev }),
    make(S.host.exams.cancel, { kind: 'cancel', ev }),
  ];
}

export function ExamRow(props: {
  readonly ev: HostEvent;
  readonly tz: string;
  readonly onAct: (d: Dialog) => void;
  readonly offering: HostOffering;
}) {
  const { ev, tz } = props;
  const actions = ev.canEdit ? rowActions(ev, props.offering, props.onAct) : undefined;
  const why = noEditText(ev);
  return (
    <HostExamCard ev={ev} tz={tz} {...(actions === undefined ? {} : { actions })}>
      <p className="sc-card__meta">
        {fmt(S.host.exams.slots, { filled: ev.filled, needed: ev.needed })}
      </p>
      {shortNotice(ev) ? <p className="sc-card__meta">{S.host.exams.shortNotice}</p> : null}
      {why === undefined ? null : <p className="sc-card__meta">{why}</p>}
      <a
        className="app-link"
        href={`#/host/exams/${eventIdOf(ev.eventPath)}`}
        aria-label={`${S.host.exams.detail}: ${ev.title}`}
      >
        {S.host.exams.detail}
      </a>
    </HostExamCard>
  );
}
