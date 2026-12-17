/** One question with fixed answers. No free text anywhere (checklist 17). */
export function Choice<T extends string>(props: {
  readonly legend: string;
  readonly name: string;
  readonly value: T | '';
  readonly options: readonly (readonly [T, string])[];
  readonly help?: string;
  readonly onChange: (v: T) => void;
}) {
  return (
    <fieldset className="app-fieldset">
      <legend>{props.legend}</legend>
      {props.help === undefined ? null : <p className="app-muted">{props.help}</p>}
      {props.options.map(([value, label]) => (
        <label key={value} className="app-radio">
          <input
            type="radio"
            name={props.name}
            checked={props.value === value}
            onChange={() => props.onChange(value)}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
