import { Attention } from './Attention';
import { Exams } from './Exams';
import { People } from './People';
import { Requests } from './Requests';
import { Roster } from './Roster';
import { Summary } from './Summary';
import { Temporary } from './Temporary';
import { Uploads } from './Uploads';

/** The coordinator's pages: Home, Requests, Summary and People with its four sub-pages (T-69). */
export function CoordinatorScreen({ path }: { readonly path: string }) {
  switch (path) {
    case '/admin/requests':
      return <Requests />;
    case '/admin/summary':
      return <Summary />;
    case '/admin/people':
      return <People />;
    case '/admin/roster':
      return <Roster />;
    case '/admin/temp':
      return <Temporary />;
    case '/admin/uploads':
      return <Uploads />;
    case '/admin/exams':
      return <Exams />;
    default:
      return <Attention />;
  }
}
