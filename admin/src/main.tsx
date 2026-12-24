import { browserStore, EscaleClient, type Schemas } from '@escale/sdk';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { loadConfig } from '../../shared/src/config.ts';
import type { Messages } from '../../shared/src/i18n.tsx';
import { loadMessages, SHARED_LOCALES } from '../../shared/src/locales.ts';
import { navigate, useRoute } from '../../shared/src/router.ts';
import { Localized, pageLanguage, start, useMode } from '../../shared/src/start.tsx';
import { Button, Note } from '../../shared/src/ui.tsx';
import { Layout } from './layout.tsx';
import { SessionProvider, type Me } from './session.tsx';
import { AcceptInvitation, MustEnrol, SignIn } from './sign-in.tsx';
import './admin.css';

const ADMIN_LOCALES = import.meta.glob('../locales/*.json', { import: 'default' });

interface Ready {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  me: Me | null;
}

let signedOut: () => void = () => undefined;

async function prepare(): Promise<Ready> {
  const { coreUrl } = await loadConfig();
  const client = new EscaleClient({
    baseUrl: coreUrl,
    // Kept until the tab closes only: a shared computer does not stay signed in
    store: browserStore(() => sessionStorage, 'escale.admin'),
    onSignedOut: () => signedOut(),
  });
  const config = await client.call('getPublicConfig');
  const me = client.isSignedIn ? await client.call('getMe').catch(() => null) : null;
  document.title = `${config.instanceName} – Escale`;
  return { client, config, me };
}

let preparation = prepare();

function Root(): ReactNode {
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [messages, setMessages] = useState<{ language: string; texts: Messages } | null>(null);
  const [mode, setMode] = useMode(ready?.config.theme ?? null);
  const setMe = useCallback((me: Me | null) => setReady((old) => old && { ...old, me }), []);
  const load = useCallback(() => {
    preparation.then(
      (value) => {
        setFailed(false);
        setReady(value);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    signedOut = () => setMe(null);
    load();
  }, [load, setMe]);
  const language = ready ? pageLanguage(null, ready.me?.language ?? null) : null;
  useEffect(() => {
    if (!language) return;
    // Without its file a language falls back to English
    loadMessages(language, SHARED_LOCALES, ADMIN_LOCALES)
      .catch(() => ({}))
      .then((texts) => setMessages({ language, texts }));
  }, [language]);
  const signOut = useCallback(() => {
    void ready?.client.signOut().catch(() => undefined);
    setMe(null);
  }, [ready?.client, setMe]);
  if (failed) {
    return (
      <main className="gate">
        <div className="panel stack">
          <Note kind="warning">The server cannot be reached.</Note>
          <Button
            onClick={() => {
              preparation = prepare();
              load();
            }}
          >
            Try again
          </Button>
        </div>
      </main>
    );
  }
  if (!ready || !messages) return null;
  const { client, config, me } = ready;
  return (
    <Localized language={messages.language} messages={messages.texts}>
      {me && !me.mustEnrollTotp ? (
        <SessionProvider {...{ client, config, me, mode, signOut }} onMode={setMode} onMe={setMe}>
          <Layout />
        </SessionProvider>
      ) : (
        <Entrance client={client} config={config} me={me} onMe={setMe} />
      )}
    </Localized>
  );
}

/** What comes before the app: a link to accept, the sign-in, or the second factor. */
function Entrance(props: {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  me: Me | null;
  onMe: (me: Me) => void;
}): ReactNode {
  const { client, config, me, onMe } = props;
  const { parts, query } = useRoute();
  const [section] = parts;
  if (me) {
    const read = (): void => void client.call('getMe').then(onMe);
    return <MustEnrol client={client} me={me} onDone={read} />;
  }
  const token = query.get('token');
  if (token && (section === 'setup' || section === 'invitation')) {
    return (
      <AcceptInvitation
        client={client}
        config={config}
        token={token}
        isSetup={section === 'setup'}
        onSession={(accepted) => {
          navigate('/', { replace: true });
          onMe(accepted);
        }}
      />
    );
  }
  return <SignIn client={client} onSession={onMe} />;
}

start(<Root />);
