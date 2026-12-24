import type { EscaleClient, Schemas } from '@escale/sdk';
import { useEffect, useState, type ReactNode } from 'react';
import type { Analytics } from '../../shared/src/analytics/analytics.ts';
import { AnalyticsContext } from '../../shared/src/analytics/context.ts';
import { createAnalytics } from '../../shared/src/analytics/drivers.ts';
import { loadConfig, type AppConfig } from '../../shared/src/config.ts';
import type { Messages } from '../../shared/src/i18n.tsx';
import { loadMessages, SHARED_LOCALES } from '../../shared/src/locales.ts';
import { navigate, parseHash } from '../../shared/src/router.ts';
import { Localized, pageLanguage, start, useMode } from '../../shared/src/start.tsx';
import { CustomerApp, Unavailable } from './app.tsx';
import { openClient, signInAddress, whoIsIn, type Me } from './session.ts';
import './customer.css';

interface Ready {
  app: AppConfig;
  client: EscaleClient;
  analytics: Analytics;
  config: Schemas['PublicConfig'];
  me: Me | null;
  language: string;
  messages: Messages;
}

/** Takes the token the host app gave in the address, which must not keep it. */
function takeHostToken(): string | null {
  const { parts, query } = parseHash(location.hash);
  if (parts[0] !== 'sign-in') return null;
  const next = query.get('next') ?? '/';
  navigate(next.startsWith('/') ? next : '/', { replace: true });
  return query.get('token');
}
const hostToken = takeHostToken();
// A link of the host app can also open in a tab that shows this app already
addEventListener('hashchange', () => {
  if (parseHash(location.hash).parts[0] === 'sign-in') location.reload();
});
let arrival: Promise<unknown> | null = null;

/** Reads everything the first screen needs. */
async function prepare(onSignedOut: () => void): Promise<Ready> {
  const app = await loadConfig();
  const client = openClient(app, onSignedOut);
  // A refused token leaves a visitor, who can sign in again
  if (hostToken) await (arrival ??= client.signInCustomer(hostToken).catch(() => undefined));
  const [config, me] = await Promise.all([client.call('getPublicConfig'), whoIsIn(client)]);
  const language = pageLanguage(config, me?.language ?? null);
  const messages = await loadMessages(language, SHARED_LOCALES);
  document.title = config.instanceName;
  const analytics = createAnalytics(app.analytics, 'customer');
  return { app, client, analytics, config, me, language, messages };
}

function Root(): ReactNode {
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const [mode, setMode] = useMode(ready?.config.theme ?? null);
  useEffect(() => {
    let gone = false;
    const forget = (): void => setReady((old) => old && { ...old, me: null });
    prepare(forget).then(
      (value) => {
        if (!gone) setReady(value);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [round]);
  if (failed && !ready) {
    return (
      <Unavailable
        onRetry={() => {
          setFailed(false);
          setRound((value) => value + 1);
        }}
      />
    );
  }
  if (!ready) return null;
  const { app, client, analytics, config, me, language, messages } = ready;
  const { signInUrl } = app;
  return (
    <Localized language={language} messages={messages}>
      <AnalyticsContext value={analytics}>
        <CustomerApp
          client={client}
          config={config}
          me={me}
          onVisitor={(visitor) => setReady({ ...ready, me: visitor })}
          signIn={
            signInUrl
              ? () => location.assign(signInAddress(signInUrl, parseHash(location.hash).path))
              : null
          }
          mode={mode}
          onMode={setMode}
        />
      </AnalyticsContext>
    </Localized>
  );
}

start(<Root />);
