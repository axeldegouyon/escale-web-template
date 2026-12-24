import type { EscaleClient, Schemas } from '@escale/sdk';
import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { CaptchaBox } from '../../shared/src/captcha.tsx';
import { useAction } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { Button, ErrorNote } from '../../shared/src/ui.tsx';
import type { Me } from './session.ts';

/** Opens the session of a visitor, after the CAPTCHA when the instance has one. */
export function VisitorGate(props: {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  onOpen: (me: Me) => void;
}): ReactNode {
  const { client, config, onOpen } = props;
  const { t, language } = useI18n();
  const open = useAction(async (captchaToken?: string) => {
    await client.startVisitor({ language, ...(captchaToken ? { captchaToken } : {}) });
    onOpen(await client.call('getMe'));
  });
  const started = useRef(false);
  const start = useEffectEvent(() => void open.run());
  const needsCheck = config.captcha !== null;
  useEffect(() => {
    if (needsCheck || started.current) return;
    started.current = true;
    start();
  }, [needsCheck]);
  return (
    <div className="page stack">
      <h1>{t('How can we help?')}</h1>
      {config.captcha && !open.busy && (
        <>
          <p>{t('First, show us that you are not a robot.')}</p>
          <CaptchaBox
            captcha={config.captcha}
            onToken={(token) => void (token && open.run(token))}
          />
        </>
      )}
      {open.busy && (
        <p className="loading" role="status">
          {t('Loading…')}
        </p>
      )}
      <ErrorNote error={open.error} />
      {open.error !== null && !config.captcha && (
        <Button icon="refresh" onClick={() => void open.run()}>
          {t('Try again')}
        </Button>
      )}
    </div>
  );
}
