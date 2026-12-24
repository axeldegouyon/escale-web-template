import type { Schemas } from '@escale/sdk';
import { useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { Badge, Button, ErrorNote, Select, TextField } from '../../../../shared/src/ui.tsx';
import { DangerButton } from '../../parts.tsx';
import { useChange, useSession } from '../../session.tsx';

const POLL_MS = 1500;

/** Exports or erases what Escale holds about one customer. */
export function Privacy(): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const [externalId, setExternalId] = useState('');
  const [kind, setKind] = useState<'export' | 'erasure'>('export');
  const [request, setRequest] = useState<Schemas['PrivacyRequest'] | null>(null);
  const create = async (): Promise<void> => {
    const customerExternalId = externalId.trim();
    setRequest(await client.call('createPrivacyRequest', { body: { kind, customerExternalId } }));
  };
  const ask = useChange(create);
  const save = useChange(async (id: string) => {
    const text = await client.call('getPrivacyArchive', { path: { id } });
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `escale-${id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });
  const waiting = request?.status === 'queued' ? request.id : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      // A failed look is no news: the next one follows
      client.call('getPrivacyRequest', { path: { id: waiting } }).then(setRequest, () => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [client, waiting]);
  return (
    <section className="panel stack">
      <h2>{t('Request of a customer')}</h2>
      <p>
        {t('Export what Escale holds about them, or erase it: tickets, files, calls of tools.')}
      </p>
      <Select
        label={t('Request')}
        value={kind}
        onValue={setKind}
        options={[
          { value: 'export', label: t('Export') },
          { value: 'erasure', label: t('Erase') },
        ]}
      />
      <TextField
        label={t('ID of the customer in your app')}
        hint={t('The "sub" of the tokens of your app')}
        value={externalId}
        onText={setExternalId}
      />
      <ErrorNote error={ask.error ?? save.error} />
      {externalId.trim() !== '' &&
        (kind === 'export' ? (
          <Button busy={ask.busy} onClick={() => void ask.run()}>
            {t('Export')}
          </Button>
        ) : (
          <DangerButton
            label={t('Erase')}
            question={t('Everything about this customer is erased. It cannot be undone.')}
            onRun={create}
          />
        ))}
      {request && (
        <div role="status" className="row">
          <Badge kind={{ queued: 'accent', done: 'good', failed: 'bad' }[request.status] as 'good'}>
            {{ queued: t('Waiting'), done: t('Done'), failed: t('Failed') }[request.status]}
          </Badge>
          {request.kind === 'export' && request.status === 'done' && (
            <>
              <Button busy={save.busy} onClick={() => void save.run(request.id)}>
                {t('Download it')}
              </Button>
              <span className="muted">
                {t('Until {date}', { date: date(request.archiveExpiresAt) })}
              </span>
            </>
          )}
        </div>
      )}
    </section>
  );
}
