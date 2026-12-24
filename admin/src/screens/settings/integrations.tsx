import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { Await, Badge, Button, Checkbox, Dialog, ErrorNote } from '../../../../shared/src/ui.tsx';
import { RecordForm } from '../../forms/record-form.tsx';
import { DangerButton, Pages, SecretDialog } from '../../parts.tsx';
import { useChange, useSession } from '../../session.tsx';

type Webhook = Schemas['Webhook'];
const EVENTS: readonly Schemas['WebhookEvent'][] = [
  'conversation.resolved',
  'handover.requested',
  'ticket.created',
  'ticket.solved',
  'ticket.overdue',
  'action.executed',
  'action.rejected',
  'email.sent',
];
const SCOPES: readonly Schemas['ApiScope'][] = [
  'knowledge:write',
  'tickets:read',
  'tickets:write',
  'reports:read',
  'privacy:manage',
  'mcp:tools',
];

/** What other programs get from Escale, and what they may ask. */
export function Integrations(): ReactNode {
  return (
    <>
      <Webhooks />
      <ApiKeys />
    </>
  );
}

function Webhooks(): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const webhooks = useLoad(() => client.call('listWebhooks'));
  const [editing, setEditing] = useState<Webhook | 'new' | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [showing, setShowing] = useState<Webhook | null>(null);
  const change = useChange(async (work: () => Promise<unknown>) => {
    await work();
    webhooks.reload();
  });
  return (
    <section className="panel stack">
      <div className="row">
        <h2 className="grow">{t('Webhooks')}</h2>
        <Button onClick={() => setEditing('new')}>{t('New webhook')}</Button>
      </div>
      <p className="muted">
        {t('Escale calls these addresses when something happens. The calls hold IDs, no text.')}
      </p>
      <ErrorNote error={change.error} />
      <Await state={webhooks}>
        {({ items }) => (
          <ul className="thread">
            {items.map((webhook) => (
              <li key={webhook.id} className="row">
                <span className="grow">
                  {webhook.url}
                  <br />
                  <span className="muted small">{webhook.events.join(', ')}</span>
                </span>
                <Checkbox
                  label={t('On')}
                  checked={webhook.active}
                  disabled={change.busy}
                  onValue={(active) =>
                    void change.run(() =>
                      client.call('updateWebhook', { path: { id: webhook.id }, body: { active } }),
                    )
                  }
                />
                <Button onClick={() => setShowing(webhook)}>{t('Calls')}</Button>
                <Button onClick={() => setEditing(webhook)}>{t('Edit')}</Button>
                <DangerButton
                  label={t('Delete')}
                  question={t('It gets no more calls.')}
                  onRun={async () => {
                    await client.call('deleteWebhook', { path: { id: webhook.id } });
                    webhooks.reload();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Await>
      {editing && (
        <Dialog
          title={editing === 'new' ? t('New webhook') : editing.url}
          onClose={() => setEditing(null)}
        >
          <RecordForm
            fields={[
              { name: 'url', kind: 'url', label: t('Address'), required: true },
              {
                ...{ name: 'events', kind: 'checks', label: t('Events') },
                options: EVENTS.map((value) => ({ value, label: value })),
              },
            ]}
            values={editing === 'new' ? {} : editing}
            submit={t('Save')}
            onSave={async (values) => {
              const body = values as { url: string; events: Schemas['WebhookEvent'][] };
              if (editing === 'new') {
                setSecret((await client.call('createWebhook', { body })).secret);
              } else {
                await client.call('updateWebhook', { path: { id: editing.id }, body });
              }
              setEditing(null);
              webhooks.reload();
            }}
          />
        </Dialog>
      )}
      {secret && (
        <SecretDialog
          title={t('Secret that signs the calls')}
          secret={secret}
          onClose={() => setSecret(null)}
        />
      )}
      {showing && <Deliveries webhook={showing} onClose={() => setShowing(null)} />}
    </section>
  );
}

function Deliveries({ webhook, onClose }: { webhook: Webhook; onClose: () => void }): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const [round, setRound] = useState(0);
  const path = { id: webhook.id };
  const test = useChange(async () => {
    await client.call('testWebhook', { path });
    setRound(round + 1);
  });
  const kinds = { queued: 'accent', delivered: 'good', failed: 'bad' } as const;
  const labels = { queued: t('Waiting'), delivered: t('Done'), failed: t('Failed') };
  return (
    <Dialog title={webhook.url} onClose={onClose} wide>
      <div className="stack">
        <Button icon="test" busy={test.busy} onClick={() => void test.run()}>
          {t('Send a test')}
        </Button>
        <ErrorNote error={test.error} />
        <Pages
          filter={String(round)}
          load={(cursor) =>
            client.call('listWebhookDeliveries', {
              path,
              query: { limit: 20, ...(cursor ? { cursor } : {}) },
            })
          }
          empty={t('Nothing here.')}
        >
          {(deliveries) =>
            deliveries.map((delivery) => (
              <details key={delivery.id}>
                <summary>
                  {delivery.event}{' '}
                  <Badge kind={kinds[delivery.status]}>{labels[delivery.status]}</Badge>{' '}
                  <span className="muted">
                    {delivery.lastStatusCode && `HTTP ${delivery.lastStatusCode} · `}
                    {date(delivery.createdAt)}
                  </span>
                </summary>
                {delivery.lastError && <p>{delivery.lastError}</p>}
                <pre tabIndex={0}>{JSON.stringify(delivery.payload, null, 2)}</pre>
              </details>
            ))
          }
        </Pages>
      </div>
    </Dialog>
  );
}

function ApiKeys(): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const keys = useLoad(() => client.call('listApiKeys'));
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  return (
    <section className="panel stack">
      <div className="row">
        <h2 className="grow">{t('API keys')}</h2>
        <Button onClick={() => setAdding(true)}>{t('New key')}</Button>
      </div>
      <Await state={keys}>
        {({ items }) => (
          <ul className="thread">
            {items.map((key) => (
              <li key={key.id} className="row">
                <span className="grow">
                  <strong>{key.name}</strong> <code>{key.prefix}…</code>
                  <br />
                  <span className="muted small">
                    {key.scopes.join(', ')} ·{' '}
                    {key.lastUsedAt
                      ? t('used on {date}', { date: date(key.lastUsedAt) })
                      : t('never used')}
                    {key.expiresAt && ` · ${t('ends on {date}', { date: date(key.expiresAt) })}`}
                  </span>
                </span>
                {key.revokedAt ? (
                  <Badge>{t('Revoked')}</Badge>
                ) : (
                  <DangerButton
                    label={t('Revoke')}
                    question={t('The programs that use it stop working at once.')}
                    onRun={async () => {
                      await client.call('revokeApiKey', { path: { id: key.id } });
                      keys.reload();
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </Await>
      {adding && (
        <Dialog title={t('New key')} onClose={() => setAdding(false)}>
          <RecordForm
            fields={[
              { name: 'name', kind: 'text', label: t('Name'), required: true },
              {
                ...{ name: 'scopes', kind: 'checks', label: t('What it may do') },
                options: SCOPES.map((value) => ({ value, label: value })),
              },
              {
                ...{ name: 'days', kind: 'number', min: 1, label: t('Days before it ends') },
                hint: t('Empty: never'),
              },
            ]}
            values={{ days: 365 }}
            submit={t('Create')}
            onSave={async ({ name, scopes, days }) => {
              const expiresAt = days
                ? new Date(Date.now() + Number(days) * 86_400_000).toISOString()
                : null;
              const created = await client.call('createApiKey', {
                body: { name: String(name), scopes: scopes as Schemas['ApiScope'][], expiresAt },
              });
              setAdding(false);
              setSecret(created.secret);
              keys.reload();
            }}
          />
        </Dialog>
      )}
      {secret && (
        <SecretDialog title={t('API key')} secret={secret} onClose={() => setSecret(null)} />
      )}
    </section>
  );
}
