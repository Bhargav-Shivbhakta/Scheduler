import { invalidInput } from './errors';
import { isId, requireId } from './paths';
import { isTemplateKind, TEMPLATES, type TemplateKind } from './templates';

const VALUE = /^[A-Za-z0-9_.:/-]{1,200}$/;
const MAX_NUMBER = 1_000_000;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** What `enqueue` takes. `data` holds IDs, codes and counts only (R-NOT-017). */
export interface MessageInput {
  /** The domain event, calendar event or week this message is about; with `kind` and the recipient it fixes the ID. */
  readonly eventId: string;
  readonly kind: string;
  readonly recipientId: string;
  readonly unitId: string;
  readonly data: Readonly<Record<string, string | number>>;
  /** Start of the shift the message is about (ISO, UTC), when there is one. */
  readonly startsAt?: string | null;
  /** Earliest send time (ISO, UTC). Default: now. */
  readonly sendAfter?: string;
  /** University address on record when a notice to a former member is queued (L10-2). */
  readonly emailSnapshot?: string | null;
  /** The fan-out job whose completion releases this message (all of one fan-out go together). */
  readonly gate?: string | null;
}

export interface CleanMessage {
  readonly eventId: string;
  readonly kind: TemplateKind;
  readonly recipientId: string;
  readonly unitId: string;
  readonly data: Readonly<Record<string, string | number>>;
  readonly startsAt: string | null;
  readonly sendAfter: string | null;
  readonly emailSnapshot: string | null;
  readonly gate: string | null;
}

/** The deterministic outbox ID `{eventId}_{kind}_{recipientId}` (R-NOT-015). */
export const messageId = (m: Pick<CleanMessage, 'eventId' | 'kind' | 'recipientId'>): string =>
  `${m.eventId}_${m.kind}_${m.recipientId}`;

function isoOrNull(value: unknown, what: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !ISO.test(value) || Number.isNaN(Date.parse(value)))
    throw invalidInput(`The ${what} must be an ISO time in UTC.`);
  return value;
}

const ADDRESS = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

function addressOrNull(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !ADDRESS.test(value))
    throw invalidInput('The address is not valid.');
  return value;
}

function cleanValue(value: unknown): string | number {
  if (typeof value === 'string' && VALUE.test(value)) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_NUMBER)
    return value;
  throw invalidInput('A message field must be an ID, a code or a small whole number.');
}

/** Copies the data object once (a getter runs once), then checks it against the template. */
function cleanData(raw: unknown, kind: TemplateKind): Record<string, string | number> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw invalidInput('The message data must be an object.');
  const entries = Object.entries(raw);
  const fields: readonly string[] = TEMPLATES[kind].fields;
  if (entries.some(([k]) => !fields.includes(k)) || entries.length !== fields.length)
    throw invalidInput('The message data does not match its template.');
  return Object.fromEntries(entries.map(([k, v]) => [k, cleanValue(v)]));
}

/** Validates a message input; every field is checked and nothing is defaulted silently. */
export function cleanMessage(input: unknown): CleanMessage {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw invalidInput('The message must be an object.');
  const m = { ...(input as Record<string, unknown>) };
  if (!isTemplateKind(m['kind'])) throw invalidInput('That message kind is not on the list.');
  const kind = m['kind'];
  const recipientId = requireId(m['recipientId'], 'recipient');
  const eventId = requireId(m['eventId'], 'event');
  if (!isId(m['unitId'])) throw invalidInput('The unit is not valid.');
  return {
    eventId,
    kind,
    recipientId,
    unitId: m['unitId'],
    data: cleanData(m['data'], kind),
    startsAt: isoOrNull(m['startsAt'], 'start time'),
    sendAfter: isoOrNull(m['sendAfter'], 'send time'),
    emailSnapshot: addressOrNull(m['emailSnapshot']),
    gate: m['gate'] === undefined || m['gate'] === null ? null : requireId(m['gate'], 'job'),
  };
}
