import { Busy } from '../screens/Busy';
import { Calendar } from '../screens/Calendar';
import { confirmTarget } from '../screens/confirm-model';
import { ConfirmEnrolment } from '../screens/ConfirmEnrolment';
import { ChangeNotice } from '../screens/ChangeNotice';
import { CheckIn } from '../screens/CheckIn';
import { Hours } from '../screens/Hours';
import { isLegalPath, LegalPage } from '../screens/Legal';
import { More } from '../screens/More';
import { MyRecords } from '../screens/MyRecords';
import { MySlots } from '../screens/MySlots';
import { HostScreens, ToHostHome } from '../screens/host/HostScreens';
import { OpenExams } from '../screens/OpenExams';
import { Prefs } from '../screens/Prefs';
import { useApp } from './ctx';

/** Hash routes. A notification link is `#/exams/<id>` and shows that exam's claim button. */
// @rule R-UX-002
export function Screen({ path }: { readonly path: string }) {
  const { session } = useApp();
  if (path.startsWith('/host')) return <HostScreens path={path} />;
  if (!isLegalPath(path) && !session.roles.includes('worker')) return <ToHostHome />;
  const exam = /^\/exams\/([\w-]+)$/.exec(path);
  if (exam?.[1] !== undefined) return <OpenExams key={path} eventId={exam[1]} />;
  const notice = /^\/notices\/([\w-]+)\/([\w-]+)$/.exec(path);
  if (notice?.[1] !== undefined && notice[2] !== undefined)
    return <ChangeNotice key={path} unitId={notice[1]} eventId={notice[2]} />;
  const target = confirmTarget(path);
  if (target !== undefined) return <ConfirmEnrolment key={path} target={target} />;
  if (isLegalPath(path)) return <LegalPage path={path} />;
  switch (path) {
    case '/slots':
      return <MySlots />;
    case '/checkin':
      return <CheckIn />;
    case '/hours':
      return <Hours />;
    case '/more':
      return <More />;
    case '/busy':
      return <Busy />;
    case '/prefs':
      return <Prefs />;
    case '/calendar':
      return <Calendar />;
    case '/records':
      return <MyRecords />;
    default:
      return <OpenExams key="all" />;
  }
}
