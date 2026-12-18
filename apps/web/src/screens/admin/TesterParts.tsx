import type { Grant, Unit } from '../../api/types';
import type { ApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { S } from '../../copy';
import { adminMessage } from './admin-errors';
import { useAdmin } from './parts';

const ROLE = S.admin.testers.roleNames as Readonly<Record<string, string>>;
const ROLES = ['worker', 'host', 'unit_admin'] as const;

/** One role per row of the grid; a tester may hold several, in the trial department. */
export function RolePicker(props: {
  readonly value: readonly Grant[];
  readonly unitId: string;
  readonly onChange: (g: readonly Grant[]) => void;
}) {
  const here = (g: Grant, r: string) => g.unitId === props.unitId && g.role === r;
  const has = (r: string) => props.value.some((g) => here(g, r));
  const toggle = (r: (typeof ROLES)[number]) =>
    props.onChange(
      has(r)
        ? props.value.filter((g) => !here(g, r))
        : [...props.value, { unitId: props.unitId, role: r }],
    );
  return (
    <fieldset className="app-fieldset">
      <legend>{S.admin.testers.roles}</legend>
      {ROLES.map((r) => (
        <label key={r} className="app-check">
          <input type="checkbox" checked={has(r)} onChange={() => toggle(r)} />
          <span>{ROLE[r]}</span>
        </label>
      ))}
    </fieldset>
  );
}

const GATE = S.admin.testers.gateItems as Readonly<Record<string, string>>;

/** The error, and for an incomplete trial setup the checks still open, each by name. */
export function Failure({ error }: { readonly error: ApiError | undefined }) {
  const { zone } = useAdmin();
  if (error === undefined) return null;
  const open = error.code === 'TRIAL_GATE_INCOMPLETE' ? (error.details.missing ?? []) : [];
  return (
    <>
      <Notice kind="error">{adminMessage(error, 'default', { tz: zone })}</Notice>
      {open.length === 0 ? null : (
        <>
          <p className="app-text">{S.admin.testers.gateMissing}</p>
          <ul className="app-plain">
            {open.map((k) => (
              <li key={k}>{GATE[k] ?? k}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** The department the grants are for: the only one, or the one chosen. */
export function UnitSelect(props: {
  readonly units: readonly Unit[];
  readonly value: string;
  readonly onChange: (id: string) => void;
}) {
  if (props.units.length < 2) return null;
  return (
    <label className="app-field">
      <span>{S.admin.testers.unit}</span>
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </label>
  );
}
