import { useEffect } from 'react';
import { canOpen } from '../../app/role';
import { useApp } from '../../app/ctx';
import { S } from '../../copy';
import { CodeScreen } from './CodeScreen';
import { ExamDetail } from './ExamDetail';
import { HostHome } from './HostHome';
import { HostMore } from './HostMore';
import { HostPrefs } from './HostPrefs';
import { MyExams } from './MyExams';
import { Denied } from './StateViews';

/** Hash routes under `#/host`. A person without the professor role gets the denied state. */
// @rule R-UX-067
export function HostScreens({ path }: { readonly path: string }) {
  const { session } = useApp();
  if (!canOpen(session.roles, path)) return <Denied text={S.host.state.noAccess} />;
  const code = /^\/host\/checkin\/([\w-]+)$/.exec(path);
  if (code?.[1] !== undefined) return <CodeScreen key={path} eventId={code[1]} />;
  const exam = /^\/host\/exams\/([\w-]+)$/.exec(path);
  if (exam?.[1] !== undefined) return <ExamDetail key={path} eventId={exam[1]} />;
  switch (path) {
    case '/host/exams':
      return <MyExams />;
    case '/host/more':
      return <HostMore />;
    case '/host/prefs':
      return <HostPrefs />;
    default:
      return <HostHome />;
  }
}

/** A person with no ISA role who lands on an ISA address is sent to Home. */
export function ToHostHome() {
  useEffect(() => {
    window.location.hash = '/host';
  }, []);
  return null;
}
