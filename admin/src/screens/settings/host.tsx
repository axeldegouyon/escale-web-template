import type { ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { Await, Note } from '../../../../shared/src/ui.tsx';
import { RecordForm } from '../../forms/record-form.tsx';
import { useSession } from '../../session.tsx';

/** How the host app signs its customers in. */
export function Host(): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const settings = useLoad(() => client.call('getHostSettings'));
  return (
    <Await state={settings}>
      {(data) => (
        <section className="panel stack">
          <Note>
            {t(
              'Your server signs a short token for the customer who is signed in to your app. Escale checks it with the key below, so customers need no other account.',
            )}
          </Note>
          <RecordForm
            changesOnly
            managed={data.managedFields}
            values={data}
            submit={t('Save')}
            onSave={async (values) => {
              settings.set(await client.call('updateHostSettings', { body: values }));
            }}
            fields={[
              {
                ...{ name: 'tokenAlgorithm', kind: 'select', label: t('Signature') },
                options: [
                  { value: 'HS256', label: t('HS256, a secret both sides know') },
                  { value: 'EdDSA', label: t('EdDSA, a key pair of your app') },
                ],
              },
              {
                ...{ name: 'tokenSecret', kind: 'secret', label: t('Secret') },
                when: (values) => values['tokenAlgorithm'] === 'HS256',
                hint: data.hasTokenSecret
                  ? t('One is stored. Leave it empty to keep it.')
                  : t('32 random characters at least'),
              },
              {
                ...{ name: 'tokenPublicKey', kind: 'long', label: t('Public key') },
                when: (values) => values['tokenAlgorithm'] === 'EdDSA',
                hint: t('In PEM format'),
              },
              {
                ...{ name: 'tokenIssuer', kind: 'text', label: t('Expected issuer (iss)') },
              },
              {
                ...{ name: 'tokenAudience', kind: 'text', label: t('Expected audience (aud)') },
              },
              {
                ...{ name: 'customerAttributes', kind: 'json' },
                label: t('Attributes the tokens may carry'),
                hint: t(
                  'A list such as [{example}]. With "rules", the model never sees the value.',
                  {
                    example:
                      '{"name": "plan", "type": "string", "allowed": ["free", "pro"], "use": "prompt"}',
                  },
                ),
              },
            ]}
          />
        </section>
      )}
    </Await>
  );
}
