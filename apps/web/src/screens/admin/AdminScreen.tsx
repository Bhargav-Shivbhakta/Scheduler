import { useApp } from '../../app/ctx';
import { areaOf, mayUse, type View } from '../../app/views';
import { Denied, OfflineNote } from './parts';
import { CoordinatorScreen } from './CoordinatorScreen';
import { Testers } from './Testers';
import { UnitTotals } from './UnitTotals';
import { AdminMore } from './AdminMore';

/** Hash routes of the coordinator, org admin and platform owner views; any other person gets permission denied (R-UX-082). */
// @rule R-UX-082
export function AdminScreen({ path, area }: { readonly path: string; readonly area: View }) {
  const { session } = useApp();
  if (!mayUse(session, areaOf(path))) return <Denied />;
  return (
    <div className="app-stack">
      <OfflineNote />
      <Routed path={path} area={area} />
    </div>
  );
}

function Routed({ path, area }: { readonly path: string; readonly area: View }) {
  if (path.endsWith('/more')) return <AdminMore />;
  if (area === 'org') return <UnitTotals />;
  if (area === 'owner') return <Testers />;
  return <CoordinatorScreen path={path} />;
}
