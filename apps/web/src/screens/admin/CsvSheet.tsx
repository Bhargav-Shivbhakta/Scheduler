import { useState } from 'react';
import type { SummaryInput } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { S } from '../../copy';
import { Button } from '../../ds';
import { adminMessage } from './admin-errors';
import { useTick } from './admin-model';
import { useAdmin } from './parts';

interface Link {
  readonly url: string;
  readonly fileName: string;
  readonly expiresAt: string;
}

function Ready({ link }: { readonly link: Link }) {
  return (
    <div className="app-stack">
      <p className="app-text">{S.admin.csv.ready}</p>
      <a className="app-link" href={link.url} download={link.fileName}>
        {S.admin.csv.download}
      </a>
    </div>
  );
}

/** A4: the handling notice and an acknowledgement, then a link that works for 15 minutes (R13-5). */
export function CsvSheet(props: { readonly input: SummaryInput; readonly onClose: () => void }) {
  const { api, now } = useApp();
  const { zone } = useAdmin();
  const online = useOnline();
  const act = useAction();
  const [ack, setAck] = useState(false);
  const [link, setLink] = useState<Link | undefined>(undefined);
  useTick(5_000);
  const expired = link !== undefined && now() >= Date.parse(link.expiresAt);
  const make = () =>
    void act.run(async () => {
      setLink(await api.call('reports.weeklySummaryCsv', { ...props.input, acknowledged: true }));
    });
  return (
    <Sheet title={S.admin.csv.title} onClose={props.onClose}>
      <p className="app-text">{S.admin.csv.handling}</p>
      <label className="app-check">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        <span>{S.admin.csv.ack}</span>
      </label>
      {ack ? null : <p className="app-muted">{S.admin.csv.ackNeeded}</p>}
      {act.error === undefined ? null : (
        <Notice kind="error">{adminMessage(act.error, 'default', { tz: zone })}</Notice>
      )}
      {link !== undefined && !expired ? <Ready link={link} /> : null}
      {expired ? <Notice kind="error">{S.admin.csv.expired}</Notice> : null}
      <Button disabled={!ack || act.busy || !online} onClick={make}>
        {act.busy ? S.admin.state.saving : expired ? S.admin.csv.again : S.admin.csv.make}
      </Button>
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.csv.close}
      </Button>
    </Sheet>
  );
}
