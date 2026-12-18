import type { PersonSummary, ShiftStatus } from '../../api/types';
import { Icon, type IconName } from '../../app/Icon';
import { S } from '../../copy';
import { Table } from './parts';
import { lateNote, totalLines } from './summary-model';

const ICON: Readonly<Record<ShiftStatus, IconName>> = {
  present: 'check',
  corrected: 'check',
  missing: 'alert',
  pending: 'info',
  contested: 'info',
};

const H = S.admin.summary;
const HEAD = [H.course, H.dateCol, H.shift, H.checkedIn, H.statusCol, H.minutesCol, H.notes];

type ShiftLine = PersonSummary['rows'][number];

function ShiftRow({ r, own }: { readonly r: ShiftLine; readonly own: boolean }) {
  const notes = [r.canChangeNote, r.updatedNote, lateNote(r, own)].filter(
    (x): x is string => x !== null,
  );
  return (
    <tr>
      <td data-label={H.course}>{r.title}</td>
      <td data-label={H.dateCol}>{r.date}</td>
      <td data-label={H.shift}>{`${r.scheduledStart} to ${r.scheduledEnd}`}</td>
      <td data-label={H.checkedIn}>{[r.method, r.checkedInAt].filter(Boolean).join(', ')}</td>
      <td data-label={H.statusCol}>
        <span className="app-iconlabel">
          <Icon name={ICON[r.status]} />
          <span>{r.statusLabel}</span>
        </span>
      </td>
      <td data-label={H.minutesCol}>{r.minutes}</td>
      <td data-label={H.notes}>
        {notes.map((n) => (
          <span key={n} className="app-text">
            {n}
            <br />
          </span>
        ))}
      </td>
    </tr>
  );
}

/** One ISA's shifts. Status is an icon plus words; the late note is plain text in the Notes cell (L3-8). */
export function PersonTable(props: {
  readonly person: PersonSummary;
  readonly unit: string;
  readonly month: string;
  readonly own: boolean;
}) {
  const { person: p } = props;
  return (
    <section className="app-stack" aria-label={p.displayName}>
      <Table caption={p.displayName} head={HEAD}>
        {p.rows.map((r) => (
          <ShiftRow key={`${r.date}-${r.scheduledStart}-${r.title}`} r={r} own={props.own} />
        ))}
      </Table>
      <ul className="app-stack app-plain">
        {totalLines(p, props.unit, props.month).map((l) => (
          <li key={l} className="app-muted">
            {l}
          </li>
        ))}
      </ul>
    </section>
  );
}
