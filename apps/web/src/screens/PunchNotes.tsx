import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { S } from '../copy';
import { isClaimed } from './punch';
import { PunchNote } from './PunchNote';

const WEEK_MS = 7 * 86_400_000;

/** The punch notes for this week's claimed exams, on My hours (P-48). */
export function PunchNotes({ weekStart, tz }: { readonly weekStart: string; readonly tz: string }) {
  const { api } = useApp();
  const list = useLoad(api.listMine);
  const from = Date.parse(weekStart);
  const mine = (list.data?.slots ?? []).filter(
    (s) =>
      isClaimed(s) && Date.parse(s.startsAt) >= from && Date.parse(s.startsAt) < from + WEEK_MS,
  );
  if (list.data === undefined) return null;
  return (
    <section className="app-stack" aria-labelledby="punch-h">
      <h3 className="sc-heading" id="punch-h">
        {S.punch.title}
      </h3>
      {mine.length === 0 ? (
        <p className="app-text">{S.punch.none}</p>
      ) : (
        <p className="app-muted">{S.punch.help}</p>
      )}
      {mine.map((s) => (
        <div key={s.slotPath} className="app-stack">
          <p className="app-text">
            <strong>{s.title}</strong>
          </p>
          <PunchNote slot={s} tz={tz} help={false} />
        </div>
      ))}
    </section>
  );
}
