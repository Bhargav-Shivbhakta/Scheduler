import { recordInvalid } from './errors';
import { toAdmins, toPerson, text, unitOf } from './handlers';
import type { Handler } from './handlers';

const eventOf = (s: Parameters<Handler>[0]): string => text(s.p['eventPath']);

/**
 * A walk-in was recorded: the original worker hears their record is waiting, and the unit admins hear
 * a decision is due (R-CHK-039). Neither names the walk-in.
 */
// @rule R-CHK-039
const requested: Handler = async (s) => {
  const path = eventOf(s);
  await toPerson(s, 'walkin_pending_original', { path }, path);
  const expiresAt = text(s.p['expiresAt']);
  await toAdmins(s, 'walkin_to_decide', unitOf(s, path), {
    unitId: unitOf(s, path),
    path,
    expiresAt,
  });
};

/** A refused walk-in: the unit admins hear it in general words; the reason stays in the audit (L16-1). */
// @rule R-CHK-043
const refused: Handler = (s) => {
  const path = eventOf(s);
  return toAdmins(s, 'walkin_refused_coordinator', unitOf(s, path), {
    unitId: unitOf(s, path),
    path,
  });
};

/** The coordinator decided: the walk-in and the original each hear their own outcome. */
// @rule R-CHK-039
const decided: Handler = async (s) => {
  const path = eventOf(s);
  const outcome = text(s.p['outcome']);
  const walkIn = { pid: text(s.p['walkInId']) };
  if (outcome === 'approved') {
    await toPerson(s, 'walkin_approved', { path }, path, walkIn);
    // An absent original gets its own notice, not the no-check-in one (M7, R-CHK-039).
    const kind =
      s.p['originalAbsent'] === true ? 'walkin_original_absent' : 'walkin_covered_original';
    await toPerson(s, kind, { path }, path);
    return;
  }
  if (outcome !== 'declined' && outcome !== 'expired')
    throw recordInvalid('The walk-in outcome is not known.');
  await toPerson(
    s,
    outcome === 'declined' ? 'walkin_declined' : 'walkin_expired',
    { path },
    path,
    walkIn,
  );
  await toPerson(s, 'walkin_unresolved_original', { path }, path);
};

/** The coordinator reversed "absent": the original is told they are shown as covered (R-CHK-049). */
// @rule R-CHK-049
const amended: Handler = (s) =>
  toPerson(s, 'walkin_amended_original', { path: eventOf(s) }, eventOf(s));

/** The walk-in is asked for their own "not enrolled" yes; approval waits for it (R-EXM-044). */
// @rule R-EXM-044
const needsConfirmation: Handler = (s) =>
  // Keyed on the event and the walk-in, so one request sends it once however often approval is tried.
  toPerson(
    s,
    'walkin_confirm_needed',
    {
      path: eventOf(s),
      expiresAt: text(s.p['expiresAt']),
      offeringPath: text(s.p['offeringPath']),
      termId: text(s.p['termId']),
    },
    eventOf(s),
    { eventId: `${eventOf(s).split('/').pop() as string}_${text(s.p['personId'])}` },
  );

export const WALKIN_HANDLERS: Readonly<Record<string, Handler>> = {
  'attendance.walkInRequested': requested,
  'attendance.walkInRefused': refused,
  'attendance.walkInDecided': decided,
  'attendance.walkInAmended': amended,
  'attendance.walkInNeedsConfirmation': needsConfirmation,
};
