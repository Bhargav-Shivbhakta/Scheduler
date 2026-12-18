import type { ImportIssue } from '../../api/types';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { groupIssues, ISSUES_SHOWN } from './import-model';

const CODES = S.admin.import.codes as Readonly<Record<string, string>>;
const FIXES = S.admin.import.fixes as Readonly<Record<string, string>>;

function IssueItem(props: {
  readonly issue: ImportIssue;
  readonly busy: boolean;
  readonly onFix: (issue: ImportIssue, fix: string) => void;
}) {
  const i = props.issue;
  const line = fmt(S.admin.import.issueLine, { row: i.row ?? '', column: i.column ?? '' });
  return (
    <li className="app-row">
      <span className="app-text">
        {line}
        {': '}
        {S.admin.import.severity[i.severity]}
        {', '}
        {S.admin.import.issueStatus[i.status]}
      </span>
      {i.status !== 'open'
        ? null
        : i.fixes.map((f) => (
            <Button
              key={f}
              variant="secondary"
              disabled={props.busy}
              aria-label={`${FIXES[f] ?? f}: ${line}`}
              onClick={() => props.onFix(i, f)}
            >
              {FIXES[f] ?? S.admin.import.otherCode}
            </Button>
          ))}
    </li>
  );
}

function Group(props: {
  readonly group: ReturnType<typeof groupIssues>[number];
  readonly busy: boolean;
  readonly onFix: (issue: ImportIssue, fix: string) => void;
}) {
  const g = props.group;
  const name = CODES[g.code] ?? S.admin.import.otherCode;
  return (
    <section className="app-stack" aria-label={name}>
      <h4 className="sc-heading">{fmt(S.admin.import.issueGroup, { code: name, n: g.total })}</h4>
      {g.total > ISSUES_SHOWN ? <p className="app-muted">{S.admin.import.issueShown}</p> : null}
      <ul className="app-stack app-plain">
        {g.shown.map((i) => (
          <IssueItem key={i.id} issue={i} busy={props.busy} onFix={props.onFix} />
        ))}
      </ul>
    </section>
  );
}

/** Issues grouped by code with the whole count; at most 200 of each are listed (IM-15). */
export function ImportIssues(props: {
  readonly issues: readonly ImportIssue[];
  readonly busy: boolean;
  readonly onFix: (issue: ImportIssue, fix: string) => void;
}) {
  if (props.issues.length === 0) return <p className="app-text">{S.admin.import.noIssues}</p>;
  return (
    <div className="app-stack">
      {groupIssues(props.issues).map((g) => (
        <Group key={g.code} group={g} busy={props.busy} onFix={props.onFix} />
      ))}
    </div>
  );
}
