import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { ModePicker } from '../../../customer/src/app.tsx';
import { Badge, Button } from '../../../shared/src/ui.tsx';
import { RecordForm } from '../forms/record-form.tsx';
import { DangerButton, useNames } from '../parts.tsx';
import { useSession } from '../session.tsx';
import { TotpEnrolment } from '../sign-in.tsx';

/** The account of the person who is signed in. */
export default function Account(): ReactNode {
  const { client, config, me, mode, onMode, onMe, signOut } = useSession();
  const { t } = useI18n();
  const { role } = useNames();
  const [enrolling, setEnrolling] = useState(false);
  const refresh = async (): Promise<void> => {
    onMe(await client.call('getMe'));
    setEnrolling(false);
  };
  return (
    <div className="stack">
      <div className="row">
        <h1 className="grow">{t('My account')}</h1>
        <Button onClick={signOut}>{t('Sign out')}</Button>
      </div>
      <p>
        {me.name} · {me.email} {me.role && <Badge>{role[me.role]}</Badge>}
      </p>
      <div className="columns">
        <section className="panel stack">
          <h2>{t('Two-factor login')}</h2>
          {me.totpEnabled ? (
            <>
              <p>
                <Badge kind="good">{t('On')}</Badge>
              </p>
              <DangerButton
                label={t('Turn it off')}
                question={t('Your password alone will then open your account.')}
                onRun={async () => {
                  await client.call('disableTotp');
                  await refresh();
                }}
              />
            </>
          ) : enrolling ? (
            <TotpEnrolment client={client} onDone={() => void refresh()} />
          ) : (
            <>
              <p>{t('A code of your phone, asked with your password.')}</p>
              <Button onClick={() => setEnrolling(true)}>{t('Set it up')}</Button>
            </>
          )}
        </section>
        <section className="panel stack">
          <h2>{t('Password')}</h2>
          <RecordForm
            fields={[
              { name: 'current', kind: 'secret', label: t('Current password'), required: true },
              {
                ...{ name: 'next', kind: 'secret', label: t('New password'), required: true },
                hint: t('{n} characters at least. A few words make a good one.', {
                  n: config.passwordMinLength,
                }),
              },
            ]}
            values={{}}
            submit={t('Change it')}
            onSave={(values) =>
              client.call('changePassword', {
                body: { current: String(values['current']), next: String(values['next']) },
              })
            }
          />
        </section>
        <section className="panel stack">
          <h2>{t('Colours')}</h2>
          <ModePicker mode={mode} onMode={onMode} />
        </section>
      </div>
    </div>
  );
}
