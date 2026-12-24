import type { ApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { fmt, S } from '../../copy';
import { deviceClock } from '../../time';
import { hostErrorText } from './host-text';

/**
 * The "your time" line for one moment (R-UX-076): the same moment on this device's clock, shown
 * only when the device reads differently from the organization's zone. Every time on a host
 * screen is shown in the organization's zone first; this is the second line.
 */
// @rule R-UX-076
export function YourTime(props: {
  readonly iso: string | undefined;
  readonly tz: string;
  /** Inside a sentence (a span) instead of its own line. */
  readonly inline?: boolean;
}) {
  if (props.iso === undefined) return null;
  const when = deviceClock(props.iso, props.tz);
  if (when === undefined) return null;
  const text = fmt(S.time.yourTime, { when });
  return props.inline === true ? (
    <span className="app-device-time"> {text}</span>
  ) : (
    <p className="sc-card__meta app-device-time">{text}</p>
  );
}

/** A refusal as a notice; a refusal that names a time also gets its "your time" line. */
export function HostError(props: {
  readonly error: ApiError;
  readonly tz: string;
  readonly text?: string;
}) {
  const timed = props.error.code === 'CHECKIN_NOT_OPEN' || props.error.code === 'CHECKIN_CLOSED';
  return (
    <Notice kind="error">
      {props.text ?? hostErrorText(props.error, props.tz)}
      {timed ? <YourTime iso={props.error.details.at} tz={props.tz} inline /> : null}
    </Notice>
  );
}
