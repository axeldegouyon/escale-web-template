import type { EscaleClient, Schemas } from '@escale/sdk';
import { type ReactNode } from 'react';
import { useAction } from './hooks.ts';
import { useI18n } from './i18n.tsx';
import { Badge, Button, ErrorNote } from './ui.tsx';

type Status = Schemas['TicketStatus'];

export function useTicketStatus(): Record<Status, string> {
  const { t } = useI18n();
  return {
    open: t('Open'),
    waiting_for_customer: t('Waiting for the customer'),
    solved: t('Solved'),
    closed: t('Closed'),
  };
}

export function StatusBadge({ status, label }: { status: Status; label?: string }): ReactNode {
  const labels = useTicketStatus();
  const kind = {
    open: 'accent',
    waiting_for_customer: 'warning',
    solved: 'good',
    closed: 'neutral',
  };
  return <Badge kind={kind[status] as 'good'}>{label ?? labels[status]}</Badge>;
}

/** Opens a file through a link that lasts a few minutes. */
export function AttachmentLink(props: {
  client: EscaleClient;
  file: Schemas['Attachment'];
}): ReactNode {
  const { client, file } = props;
  const { t, number } = useI18n();
  const open = useAction(async () => {
    const { path } = await client.call('createFileLink', { path: { id: file.id } });
    window.open(`${client.baseUrl}${path}`, '_blank', 'noopener');
  });
  return (
    <>
      <Button kind="quiet" icon="attach" busy={open.busy} onClick={() => void open.run()}>
        {file.fileName}{' '}
        <span className="muted small">
          {t('{size} KB', { size: number(Math.ceil(file.sizeBytes / 1024)) })}
        </span>
      </Button>
      <ErrorNote error={open.error} />
    </>
  );
}
