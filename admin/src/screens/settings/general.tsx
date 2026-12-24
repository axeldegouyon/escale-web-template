import type { ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { Await, Note } from '../../../../shared/src/ui.tsx';
import { RecordForm } from '../../forms/record-form.tsx';
import { readProposal } from '../../forms/values.ts';
import { Diff } from '../../parts.tsx';
import { useSession } from '../../session.tsx';

/** The settings that belong to no other page. */
export function General({ query }: { query: URLSearchParams }): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const settings = useLoad(() => client.call('getGeneralSettings'));
  const proposal = readProposal(query.get('proposal'));
  const hasCaptcha = (values: Record<string, unknown>): boolean =>
    values['captchaProvider'] !== 'none';
  return (
    <Await state={settings}>
      {(data) => {
        // A link only fills known settings, and never a secret
        const proposed = Object.fromEntries(
          Object.entries(proposal ?? {}).filter(
            ([name]) => name in data && !['hasCaptchaSecret', 'managedFields'].includes(name),
          ),
        );
        const hasProposal = Object.keys(proposed).length > 0;
        return (
          <section className="panel stack">
            {hasProposal && (
              <>
                <Note kind="warning">
                  {t('These changes were drafted for you. Nothing changes before you save.')}
                </Note>
                <Diff
                  before={Object.fromEntries(
                    Object.keys(proposed).map((name) => [name, data[name as keyof typeof data]]),
                  )}
                  after={proposed}
                />
              </>
            )}
            <RecordForm
              values={{ ...data, ...proposed }}
              changesOnly={!hasProposal}
              managed={data.managedFields}
              submit={t('Save')}
              onSave={async (values) => {
                settings.set(await client.call('updateGeneralSettings', { body: values }));
              }}
              fields={[
                {
                  ...{ name: 'instanceName', kind: 'text', required: true },
                  label: t('Name people see'),
                },
                {
                  ...{ name: 'publicBaseUrl', kind: 'url', label: t('Address of this site') },
                  hint: t('Used in the links of the emails'),
                },
                {
                  ...{ name: 'defaultLanguage', kind: 'select', label: t('Main language') },
                  options: data.languages.map((value) => ({ value, label: value })),
                },
                {
                  ...{ name: 'languages', kind: 'lines', label: t('Languages') },
                  hint: t('One code per line, such as en'),
                },
                {
                  ...{ name: 'corsAllowedOrigins', kind: 'lines' },
                  label: t('Sites that may use Escale'),
                  hint: t('One origin per line, such as https://shop.example'),
                },
                {
                  ...{ name: 'ticketNumberPrefix', kind: 'text' },
                  label: t('Start of the ticket numbers'),
                },
                {
                  ...{ name: 'ticketOverdueHours', kind: 'number', min: 1 },
                  label: t('A ticket is late after, in hours'),
                  hint: t('Empty: never'),
                },
                {
                  ...{ name: 'ticketWaitingAutosolveDays', kind: 'number', min: 1 },
                  label: t('A ticket without an answer of the customer is solved after, in days'),
                  required: true,
                },
                {
                  ...{ name: 'ticketReopenDays', kind: 'number', min: 0, required: true },
                  label: t('A solved ticket can open again for, in days'),
                },
                {
                  ...{ name: 'ticketRetentionMonths', kind: 'number', min: 1, required: true },
                  label: t('A closed ticket is erased after, in months'),
                },
                {
                  ...{ name: 'conversationAutocloseHours', kind: 'number', min: 1 },
                  label: t('A silent conversation ends after, in hours'),
                  required: true,
                },
                {
                  ...{ name: 'actionTtlMinutes', kind: 'number', min: 1, required: true },
                  label: t('An action waits for its confirmation for, in minutes'),
                },
                {
                  ...{ name: 'attachmentMaxBytes', kind: 'number', min: 1024, required: true },
                  label: t('Largest file, in bytes'),
                },
                {
                  ...{ name: 'attachmentsToAi', kind: 'checkbox' },
                  label: t('The agents read the files people attach'),
                  hint: t('They are then sent to the provider of the model.'),
                },
                {
                  ...{ name: 'llmMonthlyBudgetMicros', kind: 'money', min: 0 },
                  label: t('Most to spend on models in a month'),
                  hint: t('In the currency of the prices. The agents stop at that point.'),
                },
                {
                  ...{ name: 'staffTotpRequired', kind: 'checkbox' },
                  label: t('The team must use two-factor login'),
                },
                {
                  ...{ name: 'stepUpMinutes', kind: 'number', min: 1, required: true },
                  label: t('A password is asked again after, in minutes'),
                  hint: t('For the changes that matter'),
                },
                {
                  ...{ name: 'captchaProvider', kind: 'select', label: t('Check of visitors') },
                  options: [
                    { value: 'none', label: t('None') },
                    { value: 'turnstile', label: 'Cloudflare Turnstile' },
                    { value: 'hcaptcha', label: 'hCaptcha' },
                    { value: 'recaptcha', label: 'reCAPTCHA' },
                  ],
                },
                {
                  ...{ name: 'captchaSiteKey', kind: 'text', label: t('Public key of the check') },
                  when: hasCaptcha,
                },
                {
                  ...{ name: 'captchaSecret', kind: 'secret', when: hasCaptcha },
                  label: t('Secret of the check'),
                  hint: data.hasCaptchaSecret
                    ? t('One is stored. Leave it empty to keep it.')
                    : undefined,
                },
              ]}
            />
          </section>
        );
      }}
    </Await>
  );
}
