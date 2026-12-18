import { fmt, S } from '../../copy';
import { TextField } from '../../ds';
import { calendarDate } from './admin-model';

export function DateField(props: {
  readonly label: string;
  readonly value: string;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly onChange: (v: string) => void;
}) {
  return (
    <label className="app-field">
      <span>{props.label}</span>
      <input
        type="date"
        value={props.value}
        {...(props.min === undefined ? {} : { min: props.min })}
        {...(props.max === undefined ? {} : { max: props.max })}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

export interface Form {
  readonly email: string;
  readonly start: string;
  readonly end: string;
}

export function Fields(props: {
  readonly form: Form;
  readonly today: string;
  readonly limit: string | undefined;
  readonly onChange: (f: Form) => void;
}) {
  const { form: f, onChange } = props;
  return (
    <>
      <TextField
        label={S.admin.temp.email}
        type="email"
        autoComplete="off"
        value={f.email}
        onChange={(e) => onChange({ ...f, email: e.target.value })}
      />
      <DateField
        label={S.admin.temp.startsOn}
        value={f.start}
        min={props.today}
        onChange={(v) => onChange({ ...f, start: v })}
      />
      <DateField
        label={S.admin.temp.endsOn}
        value={f.end}
        min={f.start}
        max={props.limit}
        onChange={(v) => onChange({ ...f, end: v })}
      />
      <p className="app-muted">
        {props.limit === undefined
          ? S.admin.temp.endsLimit
          : fmt(S.admin.temp.endsLimitDate, { date: calendarDate(props.limit) })}
      </p>
    </>
  );
}
