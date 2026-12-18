import { S } from '../../copy';
import { useAdmin } from './parts';

/** The People tab: where the roster, temporary proctors, uploads and exams live. Uploads are not offered in a trial org (L3-1). */
export function People() {
  const { trial } = useAdmin();
  const links: readonly (readonly [string, string])[] = [
    ['/admin/roster', S.admin.title.roster],
    ['/admin/temp', S.admin.title.temp],
    ...(trial ? [] : [['/admin/uploads', S.admin.title.uploads] as const]),
    ['/admin/exams', S.admin.title.exams],
  ];
  return (
    <nav aria-label={S.admin.title.people}>
      <ul className="app-stack app-plain">
        {links.map(([href, label]) => (
          <li key={href}>
            <a className="app-link" href={`#${href}`}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
