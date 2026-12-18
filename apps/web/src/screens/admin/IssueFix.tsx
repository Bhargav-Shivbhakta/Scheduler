import { useState } from 'react';
import type { ImportFix, ImportIssue, ImportKind } from '../../api/types';
import { fmt, S } from '../../copy';
import { Button, TextField } from '../../ds';
import { FIELDS } from './import-model';

const FIXES = S.admin.import.fixes as Readonly<Record<string, string>>;
const LABELS = S.admin.import.fields as Readonly<Record<string, string>>;

export interface FixProps {
  readonly issue: ImportIssue;
  readonly kind: ImportKind;
  readonly busy: boolean;
  readonly line: string;
  readonly onFix: (issue: ImportIssue, fix: ImportFix) => void;
}

function MapColumn(props: FixProps) {
  const [field, setField] = useState('');
  const column = props.issue.column ?? '';
  return (
    <span className="app-row">
      <label className="app-field">
        <span>{fmt(S.admin.import.fixField, { column })}</span>
        <select value={field} onChange={(e) => setField(e.target.value)}>
          <option value="">{S.admin.import.mapAuto}</option>
          {FIELDS[props.kind].map((f) => (
            <option key={f} value={f}>
              {LABELS[f] ?? f}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="secondary"
        disabled={props.busy || field === '' || column === ''}
        aria-label={`${S.admin.import.fixApply}: ${FIXES['map_column'] ?? ''}: ${props.line}`}
        onClick={() => props.onFix(props.issue, { type: 'map_column', column, field })}
      >
        {S.admin.import.fixApply}
      </Button>
    </span>
  );
}

function AssignInstructor(props: FixProps) {
  const [email, setEmail] = useState('');
  return (
    <span className="app-row">
      <TextField
        label={S.admin.import.fixEmail}
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button
        variant="secondary"
        disabled={props.busy || email.trim() === ''}
        aria-label={`${S.admin.import.fixApply}: ${FIXES['assign_instructor'] ?? ''}: ${props.line}`}
        onClick={() => props.onFix(props.issue, { type: 'assign_instructor', email: email.trim() })}
      >
        {S.admin.import.fixApply}
      </Button>
    </span>
  );
}

const SIMPLE = ['mark_no_events', 'confirm_in_person', 'skip_row', 'accept'] as const;
type Simple = (typeof SIMPLE)[number];
const isSimple = (f: string): f is Simple => (SIMPLE as readonly string[]).includes(f);

/** The fixes the server offers for one problem, each sent as the object the server takes. */
export function IssueFix(props: FixProps) {
  return (
    <>
      {props.issue.fixes.map((f) => {
        if (f === 'map_column') return <MapColumn key={f} {...props} />;
        if (f === 'assign_instructor') return <AssignInstructor key={f} {...props} />;
        if (!isSimple(f)) return null;
        return (
          <Button
            key={f}
            variant="secondary"
            disabled={props.busy}
            aria-label={`${FIXES[f] ?? f}: ${props.line}`}
            onClick={() => props.onFix(props.issue, { type: f })}
          >
            {FIXES[f] ?? S.admin.import.otherCode}
          </Button>
        );
      })}
    </>
  );
}
