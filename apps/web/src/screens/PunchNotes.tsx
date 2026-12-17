import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { S } from '../copy';
import { isClaimed } from './punch';
import { PunchNote } from './PunchNote';

/** The punch notes for this week's claimed exams, on My hours (P-48). */
/** The week's bounds come from the server (HR-13): a DST week is 167 or 169 hours, never 7 x 24. */
export function PunchNotes({
  weekStart,
  weekEnd,
  tz,
}: {
  readonly weekStart: string;
  readonly weekEnd: string;
  readonly tz: string;
}) {
  const { api } = useApp();
  const list = useLoad(api.listMine);
  const [from, to] = [Date.parse(weekStart), Date.parse(weekEnd)];
  const mine = (list.data?.slots ?? []).filter(
    (s) => isClaimed(s) && Date.parse(s.startsAt) >= from && Date.parse(s.startsAt) < to,
  );
  if (list.data === undefined) return null;
  return (
    <section className="app-stack" aria-labelledby="punch-h">
      <h3 className="sc-heading" id="punch-h">
        {S.punch.title}
      </h3>
      {mine.length === 0 ? <p className="app-text">{S.punch.none}</p> : null}
      {mine.map((s) => (
        <div key={s.slotPath} className="app-stack">
          <p className="app-text">
            <strong>{s.title}</strong>
          </p>
          <PunchNote slot={s} tz={tz} />
        </div>
      ))}
    </section>
  );
}
