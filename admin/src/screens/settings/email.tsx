import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n, type Translator } from '../../../../shared/src/i18n.tsx';
import { Await, Badge, Button, ErrorNote, Note, TextField } from '../../../../shared/src/ui.tsx';
import { RecordForm, type FormField } from '../../forms/record-form.tsx';
import { useChange, useSession } from '../../session.tsx';

/** The SMTP server, and the check of the domain that sends. */
export function Email(): ReactNode {
  const { client, me } = useSession();
  const { t, date } = useI18n();
  const settings = useLoad(() => client.call('getEmailSettings'));
  const [selector, setSelector] = useState('');
  const [tested, setTested] = useState(false);
  const test = useChange(async () => {
    setTested(false);
    await client.call('sendTestEmail');
    setTested(true);
  });
  const check = useChange(async () => {
    const dkimSelector = selector.trim();
    await client.call('checkEmailDomain', { body: dkimSelector ? { dkimSelector } : {} });
    settings.reload();
  });
  return (
    <Await state={settings}>
      {(data) => (
        <div className="split">
          <section className="panel stack">
            {data.driver === 'http' && (
              <Note>{t('Your own service sends the emails: the server is set to use it.')}</Note>
            )}
            <RecordForm
              changesOnly
              managed={data.managedFields}
              values={data}
              submit={t('Save')}
              onSave={async (values) => {
                settings.set(await client.call('updateEmailSettings', { body: values }));
              }}
              fields={[
                { name: 'fromName', kind: 'text', label: t('Name of the sender') },
                { name: 'fromAddress', kind: 'email', label: t('Address of the sender') },
                ...(data.driver === 'smtp' ? smtpFields(data, t) : []),
              ]}
            />
          </section>
          <aside className="stack">
            <section className="panel stack">
              <h2>{t('Send a test')}</h2>
              <p className="muted">{me.email}</p>
              <ErrorNote error={test.error} />
              {tested && <Note kind="good">{t('Sent. Look at your mailbox.')}</Note>}
              <Button busy={test.busy} onClick={() => void test.run()}>
                {t('Send')}
              </Button>
            </section>
            <section className="panel stack">
              <h2>{t('Will the emails arrive?')}</h2>
              <p className="muted">
                {t('Escale looks at the DNS records that tell others to trust your domain.')}
              </p>
              <TextField
                label={t('DKIM selector')}
                hint={t('Your email provider gives it')}
                value={selector}
                onText={setSelector}
              />
              <ErrorNote error={check.error} />
              <Button busy={check.busy} onClick={() => void check.run()}>
                {t('Check the domain')}
              </Button>
              {data.dnsCheck && (
                <>
                  <p className="muted small">
                    {data.dnsCheck.domain} · {date(data.dnsCheckedAt)}
                  </p>
                  <ul className="thread">
                    {data.dnsCheck.records.map((record) => (
                      <li key={record.kind}>
                        <Badge kind={record.ok ? 'good' : 'warning'}>
                          {record.kind.toUpperCase()} {record.ok ? t('found') : t('missing')}
                        </Badge>
                        <p className="small">{record.found ?? record.advice}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </aside>
        </div>
      )}
    </Await>
  );
}

/** Fields of the SMTP server, of no use when another service sends the emails. */
function smtpFields(data: Schemas['EmailSettings'], t: Translator['t']): FormField[] {
  return [
    { name: 'smtpHost', kind: 'text', label: t('SMTP server') },
    { name: 'smtpPort', kind: 'number', min: 1, max: 65_535, label: t('Port') },
    {
      ...{ name: 'smtpTls', kind: 'select', label: t('Encryption') },
      options: [
        { value: 'starttls', label: 'STARTTLS' },
        { value: 'tls', label: 'TLS' },
        { value: 'none', label: t('None, on your own network only') },
      ],
    },
    { name: 'smtpUsername', kind: 'text', label: t('User name') },
    {
      ...{ name: 'smtpPassword', kind: 'secret', label: t('Password') },
      hint: data.hasSmtpPassword ? t('One is stored. Leave it empty to keep it.') : undefined,
    },
  ];
}
