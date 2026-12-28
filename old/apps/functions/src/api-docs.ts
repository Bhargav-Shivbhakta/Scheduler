import { BookingError } from '@scheduler/engine-booking';

/** A stored document as a plain record; anything else is a broken record, never defaulted. */
export function rec(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw))
    return raw as Record<string, unknown>;
  throw new BookingError('RECORD_INVALID', `The stored ${what} record is not valid.`);
}

export function str(v: unknown, what: string): string {
  if (typeof v === 'string' && v !== '') return v;
  throw new BookingError('RECORD_INVALID', `The stored ${what} record is not valid.`);
}

export const strings = (v: unknown, what: string): string[] => {
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v as string[];
  throw new BookingError('RECORD_INVALID', `The stored ${what} record is not valid.`);
};

export const instant = (v: unknown, what: string): number => {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  if (Number.isNaN(ms))
    throw new BookingError('RECORD_INVALID', `The stored ${what} is not valid.`);
  return ms;
};

export interface Reader {
  get<T>(path: string): Promise<T | undefined>;
}

export interface ExamFacts {
  readonly title: string;
  readonly courseCode: string;
  readonly location: { readonly building: string; readonly room: string; readonly mapUrl: string };
}

/**
 * The words a screen needs about an event: title, course code and room, from the event, its
 * offering and the organization's locations. With no locations data the map link is '' and the
 * screen hides it (C-spec 1).
 */
export async function examFacts(
  r: Reader,
  unitPath: string,
  eventPath: string,
  event: Record<string, unknown>,
): Promise<ExamFacts> {
  const offering = rec(
    await r.get<unknown>(`${unitPath}/offerings/${str(event['offeringId'], 'event')}`),
    'offering',
  );
  const first = strings(event['locationIds'], 'event')[0];
  const orgId = eventPath.split('/')[1] as string;
  const place =
    first === undefined ? undefined : await r.get<unknown>(`orgs/${orgId}/locations/${first}`);
  const loc = place === undefined ? {} : rec(place, 'location');
  return {
    title: str(event['kind'], 'event'),
    courseCode: `${str(offering['subject'], 'offering')} ${str(offering['catalog'], 'offering')}`,
    location: {
      building: typeof loc['name'] === 'string' ? loc['name'] : '',
      room: typeof loc['code'] === 'string' ? loc['code'] : '',
      mapUrl: '',
    },
  };
}
