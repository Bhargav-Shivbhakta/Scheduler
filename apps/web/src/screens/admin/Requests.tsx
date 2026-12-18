import { OverCapList } from './OverCapList';
import { useUnit } from './parts';
import { WalkIns } from './WalkIns';

/** The Requests tab: over-20 decisions (A1) and walk-in approvals (A6) for one department at a time. */
export function Requests() {
  const { unit, unitPath, picker } = useUnit();
  return (
    <div className="app-stack">
      {picker}
      <h2 className="sc-heading">{unit?.name}</h2>
      <OverCapList unitPath={unitPath} />
      <WalkIns unitPath={unitPath} />
    </div>
  );
}
