import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import { Await, Badge, Button, Dialog } from '../../../shared/src/ui.tsx';
import { RecordForm, type FormField } from '../forms/record-form.tsx';
import type { ScreenProps } from '../layout.tsx';
import { SecretDialog } from '../parts.tsx';
import { useSession } from '../session.tsx';
import { DataPolicies } from './data-policy.tsx';

type Connector = Schemas['Connector'];

/** The connections to the host app: its API, and its database. */
export default function Connectors({ parts, query }: ScreenProps): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const connectors = useLoad(() => client.call('listConnectors'));
  const [adding, setAdding] = useState<Connector['kind'] | null>(null);
  const [created, setCreated] = useState<{ id: string; key: string } | null>(null);
  const [id] = parts;
  return (
    <Await state={connectors}>
      {({ items }) => {
        const connector = items.find((item) => item.id === id);
        if (connector) {
          return (
            <ConnectorPage
              key={connector.id}
              connector={connector}
              policyId={query.get('policy')}
              reload={connectors.reload}
            />
          );
        }
        return (
          <div className="stack">
            <div className="row">
              <h1 className="grow">{t('Connections')}</h1>
              <Button onClick={() => setAdding('http')}>{t('Connect an API')}</Button>
              <Button onClick={() => setAdding('database')}>{t('Connect a database')}</Button>
            </div>
            {items.length === 0 && (
              <p className="muted">{t('Connect your app so that the agents can act in it.')}</p>
            )}
            <ul className="thread">
              {items.map((item) => (
                <li key={item.id} className="panel row">
                  <a className="grow" href={`#/connectors/${item.id}`}>
                    {item.name}
                  </a>
                  <span className="muted">
                    {item.kind === 'http' ? item.baseUrl : t('Database')}
                  </span>
                  <Badge kind={item.active ? 'good' : 'neutral'}>
                    {item.active ? t('On') : t('Off')}
                  </Badge>
                </li>
              ))}
            </ul>
            {adding && (
              <Dialog title={t('New connection')} onClose={() => setAdding(null)}>
                <ConnectorForm
                  kind={adding}
                  connector={null}
                  onSave={async (values) => {
                    const { connector: saved, assertionKey } = await client.call(
                      'createConnector',
                      { body: { ...values, kind: adding } as Schemas['ConnectorInput'] },
                    );
                    setAdding(null);
                    connectors.reload();
                    if (adding === 'http') setCreated({ id: saved.id, key: assertionKey });
                    else navigate(`/connectors/${saved.id}`);
                  }}
                />
              </Dialog>
            )}
            {created && (
              <SecretDialog
                title={t('Key that signs the requests of Escale')}
                secret={created.key}
                onClose={() => navigate(`/connectors/${created.id}`)}
              />
            )}
          </div>
        );
      }}
    </Await>
  );
}

function ConnectorPage(props: {
  connector: Connector;
  policyId: string | null;
  reload: () => void;
}): ReactNode {
  const { connector, policyId, reload } = props;
  const { client } = useSession();
  const { t } = useI18n();
  return (
    <div className="stack">
      <a href="#/connectors">{t('All connections')}</a>
      <h1>{connector.name}</h1>
      <section className="panel">
        <details open={connector.kind === 'http'}>
          <summary>{t('Settings')}</summary>
          <ConnectorForm
            kind={connector.kind}
            connector={connector}
            onSave={async (values) => {
              await client.call('updateConnector', { path: { id: connector.id }, body: values });
              reload();
            }}
          />
        </details>
      </section>
      {connector.kind === 'database' && (
        <DataPolicies connector={connector} policyId={policyId} reload={reload} />
      )}
    </div>
  );
}

function ConnectorForm(props: {
  kind: Connector['kind'];
  connector: Connector | null;
  onSave: (values: Record<string, unknown>) => Promise<unknown>;
}): ReactNode {
  const { kind, connector, onSave } = props;
  const { t } = useI18n();
  const keep = (has: boolean | undefined): string =>
    has ? t('One is stored. Leave it empty to keep it.') : '';
  const fields: FormField[] = [
    { name: 'name', kind: 'text', label: t('Name'), required: true },
    ...(kind === 'http'
      ? ([
          {
            ...{ name: 'baseUrl', kind: 'url', label: t('Address of the API'), required: true },
            hint: t('Escale sends requests to this host only.'),
          },
          {
            ...{ name: 'credential', kind: 'secret', label: t('Credential') },
            hint: `${t('Sent as it is, so write its scheme too: Bearer abc')} ${keep(connector?.hasCredential)}`,
          },
          {
            ...{ name: 'credentialHeader', kind: 'text', label: t('Header of the credential') },
            hint: t('Authorization when it is empty'),
          },
        ] satisfies FormField[])
      : ([
          {
            ...{
              name: 'readDatabaseUrl',
              kind: 'secret',
              label: t('Address with a read-only role'),
            },
            required: connector === null,
            hint: `postgres://role:password@host:5432/database ${keep(connector?.hasReadConnection)}`,
          },
          {
            ...{
              name: 'writeDatabaseUrl',
              kind: 'secret',
              label: t('Address with a role that writes'),
            },
            hint: `${t('Only when agents may change data.')} ${keep(connector?.hasWriteConnection)}`,
          },
        ] satisfies FormField[])),
    {
      ...{ name: 'allowPrivateNetwork', kind: 'checkbox', label: t('It is on a private network') },
      hint: t('Escale refuses private addresses otherwise.'),
    },
    {
      ...{ name: 'timeoutMs', kind: 'number', label: t('Longest wait, in milliseconds') },
      ...{ min: 100, max: 60_000, required: true },
    },
    ...(connector
      ? ([{ name: 'active', kind: 'checkbox', label: t('On') }] satisfies FormField[])
      : []),
  ];
  return (
    <RecordForm
      fields={fields}
      values={connector ?? { timeoutMs: 10_000 }}
      changesOnly={connector !== null}
      submit={connector ? t('Save') : t('Connect')}
      onSave={onSave}
    />
  );
}
