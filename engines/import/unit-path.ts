import { invalid } from './errors';

const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;

export function parseUnitPath(path: unknown): { orgId: string; unitId: string } {
  const m = typeof path === 'string' ? UNIT.exec(path) : null;
  if (m === null) throw invalid('The unit path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string };
}
