import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Badge, Select, TextField } from '../../../shared/src/ui.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Pages, Tabs } from '../parts.tsx';
import { useSession } from '../session.tsx';
import { CallTrace } from './run-trace.tsx';

/** Who did what: changes of the configuration, calls of the tools and emails. */
export default function Audit({ parts }: ScreenProps): ReactNode {
  const { t } = useI18n();
  const [tab = 'log'] = parts;
  return (
    <div className="stack">
      <h1>{t('Audit trail')}</h1>
      <Tabs
        label={t('Audit trail')}
        current={tab}
        tabs={[
          { key: 'log', path: '/audit', label: t('Changes') },
          { key: 'calls', path: '/audit/calls', label: t('Calls of the tools') },
          { key: 'emails', path: '/audit/emails', label: t('Emails') },
        ]}
      />
      {tab === 'calls' ? <Calls /> : tab === 'emails' ? <Emails /> : <Log />}
    </div>
  );
}

function Log(): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const [action, setAction] = useState('');
  return (
    <>
      <TextField
        label={t('Kind of change')}
        hint={t('Such as tool.published')}
        type="search"
        value={action}
        onText={setAction}
      />
      <Pages
        filter={action}
        load={(cursor) =>
          client.call('listAuditLog', {
            query: { limit: 50, ...(action ? { action } : {}), ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(entries) => (
          <ul className="thread">
            {entries.map((entry) => (
              <li key={entry.id} className="panel">
                <details>
                  <summary>
                    {entry.action}{' '}
                    <span className="muted">
                      · {entry.actorLabel ?? entry.actorKind} · {date(entry.createdAt)}
                    </span>
                  </summary>
                  <p className="muted small">
                    {entry.targetKind} {entry.targetId}
                  </p>
                  <pre tabIndex={0}>{JSON.stringify(entry.changes, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Pages>
    </>
  );
}

function Calls(): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const [outcome, setOutcome] = useState<'' | 'succeeded' | 'refused' | 'pending' | 'failed'>('');
  const [tool, setTool] = useState('');
  const wanted = { ...(outcome ? { outcome } : {}), ...(tool ? { tool } : {}) };
  return (
    <>
      <div className="row end">
        <div className="grow">
          <TextField
            label={t('Name of the tool')}
            type="search"
            value={tool}
            onText={(text) => setTool(text.trim())}
          />
        </div>
        <Select
          label={t('Result')}
          value={outcome}
          onValue={setOutcome}
          options={[
            { value: '', label: t('Any') },
            { value: 'succeeded', label: t('Done') },
            { value: 'refused', label: t('Refused') },
            { value: 'pending', label: t('Waiting') },
            { value: 'failed', label: t('Failed') },
          ]}
        />
      </div>
      <Pages
        filter={JSON.stringify(wanted)}
        load={(cursor) =>
          client.call('listToolCalls', {
            query: { ...wanted, limit: 50, ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(calls) =>
          calls.map((call) => (
            <section key={call.id} className="panel">
              <p className="muted small">
                {date(call.createdAt)} · {call.principalKind} {call.principalId}{' '}
                {call.test && <Badge>{t('Test')}</Badge>}
              </p>
              <CallTrace call={call} />
            </section>
          ))
        }
      </Pages>
    </>
  );
}

function Emails(): ReactNode {
  const { client } = useSession();
  const { t, date } = useI18n();
  const [status, setStatus] = useState<'' | 'queued' | 'sent' | 'failed'>('');
  const labels = { queued: t('Waiting'), sent: t('Sent'), failed: t('Failed') };
  const kinds = { queued: 'accent', sent: 'good', failed: 'bad' } as const;
  return (
    <>
      <Select
        label={t('Status')}
        value={status}
        onValue={setStatus}
        options={[
          { value: '', label: t('Any') },
          ...(['queued', 'sent', 'failed'] as const).map((value) => ({
            value,
            label: labels[value],
          })),
        ]}
      />
      <Pages
        filter={status}
        load={(cursor) =>
          client.call('listEmails', {
            query: { limit: 50, ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(emails) => (
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('Email')}</th>
                  <th>{t('Status')}</th>
                  <th>{t('Date')}</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((email) => (
                  <tr key={email.id}>
                    <th scope="row">
                      {email.ticketId ? (
                        <a href={`#/tickets/${email.ticketId}`}>{email.kind}</a>
                      ) : (
                        email.kind
                      )}
                    </th>
                    <td>
                      <Badge kind={kinds[email.status]}>{labels[email.status]}</Badge>{' '}
                      {email.lastError}
                    </td>
                    <td>{date(email.sentAt ?? email.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Pages>
    </>
  );
}
