import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { STATUS_ORDER, type Rule, type Severity, type Status } from './types';

const SEVERITIES: readonly string[] = ['critical', 'major', 'minor'];
const STATUSES: readonly string[] = [...STATUS_ORDER, 'retired'];
const ID_PATTERN = /^R-[A-Z0-9]+-\d{3}$/;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function toRule(raw: Record<string, unknown>): Rule {
  const id = String(raw['id'] ?? '');
  if (!ID_PATTERN.test(id)) throw new Error(`Invalid rule id: ${id}`);
  const severity = String(raw['severity']);
  const status = String(raw['status']);
  if (!SEVERITIES.includes(severity)) throw new Error(`${id}: invalid severity ${severity}`);
  if (!STATUSES.includes(status)) throw new Error(`${id}: invalid status ${status}`);
  const supersededBy = raw['superseded_by'] ? String(raw['superseded_by']) : null;
  if (status === 'retired' && supersededBy === null) {
    throw new Error(`${id}: a retired rule needs superseded_by`);
  }
  return {
    id,
    rule: String(raw['rule'] ?? ''),
    severity: severity as Severity,
    status: status as Status,
    verifyBy: strings(raw['verify_by']),
    design: strings(raw['design']),
    supersededBy,
  };
}

export function parseCatalog(yamlText: string): Rule[] {
  const data: unknown = parse(yamlText);
  if (!Array.isArray(data)) throw new Error('rules.yaml must be a list of rules');
  const rules = data.map((r) => toRule(r as Record<string, unknown>));
  const seen = new Set<string>();
  for (const r of rules) {
    if (seen.has(r.id)) throw new Error(`Duplicate rule id: ${r.id}`);
    seen.add(r.id);
  }
  return rules;
}

export function loadCatalog(path: string): Rule[] {
  return parseCatalog(readFileSync(path, 'utf8'));
}
