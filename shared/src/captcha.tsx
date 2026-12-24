import type { Schemas } from '@escale/sdk';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useI18n } from './i18n.tsx';
import { Note } from './ui.tsx';

type Captcha = NonNullable<Schemas['PublicConfig']['captcha']>;
interface CaptchaApi {
  ready?: (done: () => void) => void;
  render: (
    element: HTMLElement,
    options: { sitekey: string; callback: (token: string) => void; 'expired-callback': () => void },
  ) => unknown;
}

const PROVIDERS = {
  turnstile: {
    global: 'turnstile',
    script: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  },
  hcaptcha: { global: 'hcaptcha', script: 'https://js.hcaptcha.com/1/api.js?render=explicit' },
  recaptcha: {
    global: 'grecaptcha',
    script: 'https://www.google.com/recaptcha/api.js?render=explicit',
  },
} as const;

/** Loads the script of the provider: only when an administrator turned the CAPTCHA on. */
async function loadApi(provider: Captcha['provider']): Promise<CaptchaApi> {
  const { global, script } = PROVIDERS[provider];
  const page = window as unknown as Record<string, CaptchaApi | undefined>;
  if (!page[global]) {
    await new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = script;
      element.onload = resolve;
      element.onerror = reject;
      document.head.append(element);
    });
  }
  const api = page[global]!;
  if (api.ready && provider !== 'turnstile') await new Promise<void>((done) => api.ready!(done));
  return api;
}

/** Shows the CAPTCHA, and gives its answer; an empty one when it has expired. */
export function CaptchaBox(props: {
  captcha: Captcha;
  onToken: (token: string) => void;
}): ReactNode {
  const { captcha, onToken } = props;
  const { provider, siteKey } = captcha;
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const give = useEffectEvent(onToken);
  useEffect(() => {
    loadApi(provider)
      .then((api) => {
        if (!box.current || box.current.childElementCount > 0) return;
        const place = document.createElement('div');
        box.current.append(place);
        api.render(place, {
          sitekey: siteKey,
          callback: (token) => give(token),
          'expired-callback': () => give(''),
        });
      })
      .catch(() => setFailed(true));
  }, [provider, siteKey]);
  if (failed) {
    return (
      <Note kind="warning">
        {t('The check against robots did not load. A blocker may stop it.')}
      </Note>
    );
  }
  return <div ref={box} className="captcha" />;
}
