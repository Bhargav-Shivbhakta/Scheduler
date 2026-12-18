import type { CheckDef, CheckId } from './types';

const def = (
  id: CheckId,
  mode: CheckDef['mode'],
  audience: CheckDef['audience'],
  deletes = false,
): CheckDef => ({ id, mode, audience, deletes });

/** The 21 checks of the spec, in the order a run takes them. */
export const CHECKS: readonly CheckDef[] = [
  def('H-01', 'A', 'ops'),
  def('H-02', 'AP', 'ops'),
  def('H-03', 'P', 'ops'),
  def('H-04', 'AP', 'ops'),
  def('H-05', 'A', 'ops'),
  def('H-06', 'P', 'ops'),
  def('H-07', 'A', 'ops', true),
  def('H-08', 'A', 'ops', true),
  def('H-09', 'A', 'ops'),
  def('H-10', 'AP', 'ops'),
  def('H-11', 'A', 'ops'),
  def('H-12', 'A', 'ops'),
  def('H-13', 'P', 'coordinator'),
  def('H-14', 'P', 'coordinator'),
  def('H-15', 'P', 'coordinator'),
  def('H-16', 'P', 'info'),
  def('H-17', 'P', 'coordinator'),
  def('H-18', 'P', 'coordinator'),
  def('H-19', 'P', 'ops'),
  def('H-20', 'P', 'ops'),
  def('H-21', 'A', 'ops', true),
];

export function checkById(id: string): CheckDef | undefined {
  return CHECKS.find((c) => c.id === id);
}
