import type { Role } from '../api/types';
import { S } from '../copy';
import { Button } from '../ds';
import { rememberRole } from './role';

/** "View as: ISA / Professor" for a person who holds both roles (T-69). Hidden for one role. */
// @rule R-UX-067
export function RoleSwitcher({
  roles,
  current,
}: {
  readonly roles: readonly Role[];
  readonly current: Role;
}) {
  if (roles.length < 2) return null;
  const go = (role: Role) => {
    rememberRole(role);
    window.location.hash = role === 'host' ? '/host' : '/exams';
  };
  return (
    <div role="group" aria-label={S.host.role.group} className="app-stack">
      <p className="app-muted">{S.host.role.label}</p>
      <div className="app-row">
        {(['worker', 'host'] as const).map((role) => (
          <Button
            key={role}
            variant="secondary"
            aria-pressed={role === current}
            onClick={() => go(role)}
          >
            {role === 'host' ? S.host.role.host : S.host.role.isa}
          </Button>
        ))}
      </div>
    </div>
  );
}
