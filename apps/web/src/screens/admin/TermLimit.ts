import { useApp } from '../../app/ctx';

/** The last day access may run to: the sign-in's term end, or the date the server named in a refusal (P-68). */
export function useTermEnd(fromError: string | undefined): string | undefined {
  const { session } = useApp();
  return fromError ?? session.admin?.termEndsOn ?? undefined;
}
