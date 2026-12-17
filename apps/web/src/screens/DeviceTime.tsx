import { fmt, S } from '../copy';
import { deviceRange } from '../time';

interface Props {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly tz: string;
}

/**
 * The second time line (P-56): the same range on this device's clock, shown only when the device
 * is set to a zone that reads differently from the organization's. The first line is always the
 * organization's zone with its name.
 */
// @rule R-UX-052
export function DeviceTime({ startsAt, endsAt, tz }: Props) {
  const when = deviceRange(startsAt, endsAt, tz);
  if (when === undefined) return null;
  return <p className="sc-card__meta app-device-time">{fmt(S.time.yourTime, { when })}</p>;
}
