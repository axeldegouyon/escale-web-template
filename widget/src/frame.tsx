import { browserStore, EscaleClient, type ClientTool, type Schemas } from '@escale/sdk';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CustomerApp, Unavailable } from '../../customer/src/app.tsx';
import { whoIsIn, type Me } from '../../customer/src/session.ts';
import type { Analytics } from '../../shared/src/analytics/analytics.ts';
import { AnalyticsContext } from '../../shared/src/analytics/context.ts';
import { createAnalytics } from '../../shared/src/analytics/drivers.ts';
import { loadConfig } from '../../shared/src/config.ts';
import type { Messages } from '../../shared/src/i18n.tsx';
import { loadMessages, SHARED_LOCALES } from '../../shared/src/locales.ts';
import { Localized, pageLanguage, start, useMode } from '../../shared/src/start.tsx';
import { PageBridge } from './bridge.ts';
import '../../customer/src/customer.css';

interface Ready {
  bridge: PageBridge;
  client: EscaleClient;
  analytics: Analytics;
  config: Schemas['PublicConfig'];
  me: Me | null;
  language: string;
  messages: Messages;
}

async function prepare(): Promise<Ready> {
  const { coreUrl, analytics: measured } = await loadConfig();
  const config = await new EscaleClient({ baseUrl: coreUrl }).call('getPublicConfig');
  const bridge = await PageBridge.connect(config.allowedOrigins);
  const { signedIn } = bridge.opening;
  const client = new EscaleClient({
    baseUrl: coreUrl,
    ...(signedIn
      ? // The page always knows who its customer is now: nothing older is kept
        { hostToken: () => bridge.hostToken() }
      : { store: browserStore(() => sessionStorage, 'escale.widget') }),
  });
  const me = signedIn ? await client.call('getMe') : await whoIsIn(client);
  const language = pageLanguage(config, bridge.opening.language ?? me?.language ?? null);
  const messages = await loadMessages(language, SHARED_LOCALES);
  const analytics = createAnalytics(measured, 'widget');
  return { bridge, client, analytics, config, me, language, messages };
}

let preparation: Promise<Ready> | null = null;

function Root(): ReactNode {
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useMode(ready?.config.theme ?? null);
  useEffect(() => {
    // The page presents itself once
    (preparation ??= prepare()).then(setReady, () => setFailed(true));
  }, []);
  const bridge = ready?.bridge;
  const tools = useMemo(
    () =>
      Object.fromEntries(
        (bridge?.opening.tools ?? []).map((name): [string, ClientTool] => [
          name,
          (args) => bridge!.runTool(name, args),
        ]),
      ),
    [bridge],
  );
  if (failed) return <Unavailable onRetry={() => location.reload()} />;
  if (!ready) return null;
  const { client, analytics, config, me, language, messages } = ready;
  return (
    <Localized language={language} messages={messages}>
      <AnalyticsContext value={analytics}>
        <CustomerApp
          client={client}
          config={config}
          me={me}
          onVisitor={(visitor) => setReady({ ...ready, me: visitor })}
          signIn={null}
          mode={mode}
          onMode={setMode}
          tools={tools}
          onClose={() => ready.bridge.close()}
        />
      </AnalyticsContext>
    </Localized>
  );
}

start(<Root />);
