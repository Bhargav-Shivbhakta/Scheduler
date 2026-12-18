import type { WalkInDeclineReason, WalkInRow } from '../../api/types';
import { WALKIN_DECLINE_REASONS } from '../../api/types';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';

/** What to record for the assigned ISA; only on this screen, never sent as a name (the server takes a yes or no). */
export type Pick = 'mark' | 'leave';

/** The two choices for the assigned ISA; neither is preselected, and Approve waits for one (L3-7). */
function pickOptions(): readonly (readonly [Pick, string])[] {
  return [
    ['mark', S.admin.walkin.recordAs],
    ['leave', S.admin.walkin.leave],
  ];
}

export function Approve(props: {
  readonly row: WalkInRow;
  readonly names: Readonly<Record<string, string>>;
  readonly outcome: Pick | '';
  readonly onOutcome: (o: Pick) => void;
  readonly off: boolean;
  readonly busy: boolean;
  readonly onSend: () => void;
}) {
  const { names, outcome } = props;
  return (
    <>
      <Choice
        legend={fmt(S.admin.walkin.legend, names)}
        name={`out-${props.row.subPath}`}
        value={outcome}
        options={pickOptions()}
        help={fmt(S.admin.walkin.help, names)}
        onChange={props.onOutcome}
      />
      {outcome === '' ? <p className="app-muted">{S.admin.walkin.chooseOne}</p> : null}
      <Button disabled={props.off || outcome === ''} onClick={props.onSend}>
        {props.busy ? S.admin.state.saving : S.admin.walkin.approve}
      </Button>
    </>
  );
}

export function Decline(props: {
  readonly path: string;
  readonly reason: WalkInDeclineReason | '';
  readonly onReason: (r: WalkInDeclineReason) => void;
  readonly off: boolean;
  readonly onSend: () => void;
}) {
  return (
    <>
      <Choice
        legend={S.admin.walkin.declineLegend}
        name={`dec-${props.path}`}
        value={props.reason}
        options={WALKIN_DECLINE_REASONS.map((r) => [r, S.admin.walkin.declineReasons[r]] as const)}
        onChange={props.onReason}
      />
      <Button
        variant="secondary"
        disabled={props.off || props.reason === ''}
        onClick={props.onSend}
      >
        {S.admin.walkin.decline}
      </Button>
    </>
  );
}
