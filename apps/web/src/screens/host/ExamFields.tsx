import { EXAM_KINDS, type ExamKind, type HostLocation, type HostOffering } from '../../api/types';
import { fmt, S } from '../../copy';
import { TextField } from '../../ds';
import type { Values } from './exam-values';

type Set = <K extends keyof Values>(k: K, value: Values[K]) => void;

function Rooms(props: {
  readonly v: Values;
  readonly set: Set;
  readonly rooms: readonly HostLocation[];
  readonly unit: string;
}) {
  const { v, set } = props;
  return (
    <fieldset className="app-fieldset">
      <legend>{S.host.editor.room}</legend>
      {props.rooms.length === 0 ? (
        <p className="app-muted">{fmt(S.host.editor.noRooms, { unit: props.unit })}</p>
      ) : null}
      {props.rooms.map((r) => (
        <label key={r.id} className="sc-check">
          <input
            type="checkbox"
            checked={v.rooms.includes(r.id)}
            onChange={(e) =>
              set(
                'rooms',
                e.target.checked ? [...v.rooms, r.id] : v.rooms.filter((x) => x !== r.id),
              )
            }
          />
          <span>{`${r.building} · ${r.room}`}</span>
        </label>
      ))}
    </fieldset>
  );
}

function When(props: { readonly v: Values; readonly set: Set; readonly bad: string | undefined }) {
  const { v, set, bad } = props;
  return (
    <>
      <label className="app-radio">
        <span>{S.host.editor.kind}</span>
        <select
          className="sc-input"
          value={v.kind}
          onChange={(e) => set('kind', e.target.value as ExamKind)}
        >
          {EXAM_KINDS.map((k) => (
            <option key={k} value={k}>
              {S.host.editor.kinds[k]}
            </option>
          ))}
        </select>
      </label>
      <TextField
        label={S.host.editor.date}
        type="date"
        value={v.date}
        onChange={(e) => set('date', e.target.value)}
      />
      <TextField
        label={S.host.editor.start}
        type="time"
        value={v.start}
        onChange={(e) => set('start', e.target.value)}
      />
      <TextField
        label={S.host.editor.end}
        type="time"
        value={v.end}
        error={bad}
        onChange={(e) => set('end', e.target.value)}
      />
    </>
  );
}

export function ExamFields(props: {
  readonly v: Values;
  readonly set: Set;
  readonly bad: string | undefined;
  readonly rooms: readonly HostLocation[];
  readonly offering: HostOffering;
}) {
  const { v, set } = props;
  return (
    <>
      <When v={v} set={set} bad={props.bad} />
      <Rooms v={v} set={set} rooms={props.rooms} unit={props.offering.unit.name} />
      <label className="sc-check">
        <input
          type="checkbox"
          checked={v.inPerson}
          onChange={(e) => set('inPerson', e.target.checked)}
        />
        <span>{S.host.editor.inPerson}</span>
      </label>
      <TextField
        label={S.host.editor.extra}
        type="number"
        inputMode="numeric"
        min={0}
        max={10}
        value={v.extra}
        onChange={(e) => set('extra', e.target.value)}
      />
    </>
  );
}
