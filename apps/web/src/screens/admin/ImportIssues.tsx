import type { ImportFix, ImportIssue, ImportKind } from '../../api/types';
import { fmt, S } from '../../copy';
import { IssueFix } from './IssueFix';
import { groupIssues, ISSUES_SHOWN } from './import-model';

const CODES = S.admin.import.codes as Readonly<Record<string, string>>;

function IssueItem(props: {
  readonly issue: ImportIssue;
  readonly busy: boolean;
  readonly kind: ImportKind;
  readonly onFix: (issue: ImportIssue, fix: ImportFix) => void;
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
      {i.status !== 'open' ? null : <IssueFix {...props} issue={i} line={line} />}
    </li>
  );
}

function Group(props: {
  readonly group: ReturnType<typeof groupIssues>[number];
  readonly busy: boolean;
  readonly kind: ImportKind;
  readonly onFix: (issue: ImportIssue, fix: ImportFix) => void;
}) {
  const g = props.group;
  const name = CODES[g.code] ?? S.admin.import.otherCode;
  return (
    <section className="app-stack" aria-label={name}>
      <h4 className="sc-heading">{fmt(S.admin.import.issueGroup, { code: name, n: g.total })}</h4>
      {g.total > ISSUES_SHOWN ? <p className="app-muted">{S.admin.import.issueShown}</p> : null}
      <ul className="app-stack app-plain">
        {g.shown.map((i) => (
          <IssueItem key={i.id} issue={i} busy={props.busy} kind={props.kind} onFix={props.onFix} />
        ))}
      </ul>
    </section>
  );
}

/** Issues grouped by code with the whole count; at most 200 of each are listed (IM-15). */
export function ImportIssues(props: {
  readonly issues: readonly ImportIssue[];
  readonly busy: boolean;
  readonly kind: ImportKind;
  readonly onFix: (issue: ImportIssue, fix: ImportFix) => void;
}) {
  if (props.issues.length === 0) return <p className="app-text">{S.admin.import.noIssues}</p>;
  return (
    <div className="app-stack">
      {groupIssues(props.issues).map((g) => (
        <Group key={g.code} group={g} busy={props.busy} kind={props.kind} onFix={props.onFix} />
      ))}
    </div>
  );
}
