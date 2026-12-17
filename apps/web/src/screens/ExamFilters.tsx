import type { Unit } from '../api/types';
import { courseTone } from '../course';
import { S } from '../copy';
import { ALL, type Filter } from './filter';

interface Props {
  readonly units: readonly Unit[];
  readonly courses: readonly string[];
  readonly filter: Filter;
  readonly onChange: (next: Filter) => void;
}

function Chip(props: {
  readonly label: string;
  readonly pressed: boolean;
  readonly tone?: number;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="app-filter"
      aria-pressed={props.pressed}
      data-course={props.tone}
      onClick={props.onClick}
    >
      {props.tone === undefined ? null : <span className="sc-chip__dot" aria-hidden="true" />}
      {props.label}
    </button>
  );
}

/** Department chips (All plus the worker's own units) and, inside a department, class chips. */
export function ExamFilters({ units, courses, filter, onChange }: Props) {
  return (
    <div className="app-stack">
      <div role="group" aria-label={S.filters.units} className="app-chips">
        <Chip
          label={S.filters.all}
          pressed={filter.unit === ALL}
          onClick={() => onChange({ unit: ALL, course: ALL })}
        />
        {units.map((u) => (
          <Chip
            key={u.id}
            label={u.name}
            pressed={filter.unit === u.id}
            onClick={() => onChange({ unit: u.id, course: ALL })}
          />
        ))}
      </div>
      {filter.unit === ALL || courses.length === 0 ? null : (
        <div role="group" aria-label={S.filters.courses} className="app-chips">
          <Chip
            label={S.filters.allClasses}
            pressed={filter.course === ALL}
            onClick={() => onChange({ ...filter, course: ALL })}
          />
          {courses.map((code) => (
            <Chip
              key={code}
              label={code}
              tone={courseTone(code)}
              pressed={filter.course === code}
              onClick={() => onChange({ ...filter, course: code })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
