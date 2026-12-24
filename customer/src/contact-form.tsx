import type { EscaleClient, Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useAnalytics } from '../../shared/src/analytics/context.ts';
import { CaptchaBox } from '../../shared/src/captcha.tsx';
import { useAction } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { Button, ErrorNote, Note, TextArea, TextField } from '../../shared/src/ui.tsx';

/** Lets a visitor leave a message, since only a customer has tickets. */
export function ContactForm(props: {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
}): ReactNode {
  const { client, config } = props;
  const { t } = useI18n();
  const analytics = useAnalytics();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [sent, setSent] = useState(false);
  const submit = useAction(async () => {
    await client.call('contactSupport', {
      body: { email, message, ...(captchaToken ? { captchaToken } : {}) },
    });
    analytics.event('contact_sent');
    setSent(true);
  });
  if (sent) return <Note kind="good">{t('Your message is sent. The team answers by email.')}</Note>;
  return (
    <form
      className="panel stack"
      onSubmit={(event) => {
        event.preventDefault();
        void submit.run();
      }}
    >
      <h3>{t('Leave a message to the team')}</h3>
      <TextField
        label={t('Your email')}
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        value={email}
        onText={setEmail}
      />
      <TextArea
        label={t('Your message to the team')}
        required
        maxLength={5000}
        value={message}
        onText={setMessage}
      />
      {config.captcha && <CaptchaBox captcha={config.captcha} onToken={setCaptchaToken} />}
      <ErrorNote error={submit.error} />
      <Button
        kind="primary"
        type="submit"
        busy={submit.busy}
        disabled={config.captcha !== null && !captchaToken}
      >
        {t('Send')}
      </Button>
    </form>
  );
}
