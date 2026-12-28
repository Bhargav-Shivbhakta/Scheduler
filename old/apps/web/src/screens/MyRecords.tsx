import { useState } from 'react';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction } from '../app/hooks';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { recordsError } from './records-error';

/** More → Download my records (R-UX-057): the person's own file, by a short-lived link. */
// @rule R-UX-057
export function MyRecords() {
  const { api } = useApp();
  const action = useAction();
  const [file, setFile] = useState<{ readonly url: string; readonly fileName: string } | undefined>(
    undefined,
  );
  const get = async () => {
    setFile(undefined);
    const out = await action.run(() => api.myRecords());
    if (out !== undefined) setFile({ url: out.url, fileName: out.fileName });
  };
  return (
    <section className="app-stack" aria-labelledby="rec-h">
      <h2 className="sc-heading" id="rec-h">
        {S.records.title}
      </h2>
      <p className="app-text">{S.records.intro}</p>
      {action.error === undefined ? null : (
        <Notice kind="error">{recordsError(action.error)}</Notice>
      )}
      <Button block disabled={action.busy} onClick={() => void get()}>
        {action.busy ? S.records.working : S.records.button}
      </Button>
      {file === undefined ? null : (
        <div className="app-stack" role="status">
          <p className="app-text">{S.records.ready}</p>
          <a
            className="app-link"
            href={file.url}
            download={file.fileName}
            rel="noopener noreferrer"
          >
            {fmt(S.records.link, { file: file.fileName })}
          </a>
        </div>
      )}
    </section>
  );
}
