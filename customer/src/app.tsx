import type { ClientTool, EscaleClient, Schemas } from '@escale/sdk';
import { useMemo, useState, type ReactNode } from 'react';
import { usePageViews } from '../../shared/src/analytics/context.ts';
import { ChatView } from '../../shared/src/chat/chat-view.tsx';
import { useI18n } from '../../shared/src/i18n.tsx';
import { navigate, useRoute } from '../../shared/src/router.ts';
import { Button, Icon, Note, Select } from '../../shared/src/ui.tsx';
import type { Mode } from '../../shared/src/theme.ts';
import { ContactForm } from './contact-form.tsx';
import { NewTicket } from './new-ticket.tsx';
import type { Me } from './session.ts';
import { TicketList } from './ticket-list.tsx';
import { TicketPage } from './ticket-page.tsx';
import { VisitorGate } from './visitor-gate.tsx';

export interface CustomerAppProps {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  me: Me | null;
  onVisitor: (me: Me) => void;
  /** Where a customer signs in, when the host app has a page for it. */
  signIn: (() => void) | null;
  mode: Mode;
  onMode: (mode: Mode) => void;
  /** What the agent can do in the page around the widget. */
  tools?: Readonly<Record<string, ClientTool>>;
  /** Set in the widget, which has its own frame. */
  onClose?: () => void;
}

/** The customer side: the chat first, then the tickets. */
export function CustomerApp(props: CustomerAppProps): ReactNode {
  const { config, me, onClose, signIn } = props;
  const { t } = useI18n();
  const route = useRoute();
  usePageViews(route.parts);
  const isCustomer = me?.kind === 'customer';
  const [section] = route.parts;
  return (
    <div className={onClose ? 'app framed' : 'app'}>
      <a className="skip" href="#main" onClick={skipToMain}>
        {t('Skip to the content')}
      </a>
      <header className="bar">
        <Brand config={config} coreUrl={props.client.baseUrl} />
        <nav aria-label={t('Main')}>
          <a href="#/" aria-current={section === undefined ? 'page' : undefined}>
            <Icon name="chat" />
            {t('Chat')}
          </a>
          {isCustomer && (
            <a href="#/tickets" aria-current={section === 'tickets' ? 'page' : undefined}>
              <Icon name="ticket" />
              {t('My tickets')}
            </a>
          )}
        </nav>
        {!isCustomer && signIn && (
          <Button kind="quiet" icon="person" onClick={signIn}>
            {t('Sign in')}
          </Button>
        )}
        {onClose ? (
          <Button kind="quiet" icon="close" aria-label={t('Close the chat')} onClick={onClose} />
        ) : (
          <ModePicker mode={props.mode} onMode={props.onMode} />
        )}
      </header>
      <main id="main" tabIndex={-1}>
        <Page {...props} parts={route.parts} />
      </main>
    </div>
  );
}

/** Moves the focus without touching the address, which the router reads. */
function skipToMain(event: { preventDefault(): void }): void {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

function Page(props: CustomerAppProps & { parts: string[] }): ReactNode {
  const { client, config, me, onVisitor, signIn, parts } = props;
  const { t } = useI18n();
  const [section, id] = parts;
  if (section === 'tickets') {
    if (me?.kind !== 'customer') {
      return (
        <div className="page stack">
          <h1>{t('Sign in to see your tickets')}</h1>
          <p>{t('Open the support from your account, and your tickets show here.')}</p>
          {signIn && (
            <Button kind="primary" onClick={signIn}>
              {t('Sign in')}
            </Button>
          )}
        </div>
      );
    }
    if (id === 'new') return <NewTicket client={client} config={config} />;
    if (id) return <TicketPage key={id} client={client} config={config} id={id} />;
    return <TicketList client={client} />;
  }
  if (section !== undefined && section !== 'chat') {
    return (
      <div className="page stack">
        <h1>{t('This page does not exist')}</h1>
        <a href="#/">{t('Go to the chat')}</a>
      </div>
    );
  }
  if (!me) return <VisitorGate client={client} config={config} onOpen={onVisitor} />;
  return <Home {...props} me={me} ticketId={section === 'chat' ? id : undefined} />;
}

function Home(props: CustomerAppProps & { me: Me; ticketId: string | undefined }): ReactNode {
  const { client, config, me, tools, ticketId } = props;
  const { t, language } = useI18n();
  const isCustomer = me.kind === 'customer';
  const options = useMemo(
    () => ({ language, ...(ticketId ? { ticketId } : {}), ...(tools ? { tools } : {}) }),
    [language, ticketId, tools],
  );
  return (
    <ChatView
      key={`${me.id}-${ticketId ?? ''}`}
      client={client}
      options={options}
      storageKey={`escale.chat.${me.id}.${ticketId ?? ''}`}
      title={t('How can we help?')}
      examples={
        isCustomer
          ? [t('Where is my order?'), t('I want to change something on my account')]
          : [t('What can you help me with?'), t('I want to contact the team')]
      }
      files={isCustomer ? config.attachments : null}
      forCustomer={isCustomer}
      onTicket={(ticket) => navigate(`/tickets/${ticket}`)}
      contact={<ContactForm client={client} config={config} />}
    />
  );
}

function Brand(props: { config: Schemas['PublicConfig']; coreUrl: string }): ReactNode {
  const { config, coreUrl } = props;
  if (!config.theme.hasLogo) return <strong className="brand">{config.instanceName}</strong>;
  return <img className="brand logo" src={`${coreUrl}/v1/theme/logo`} alt={config.instanceName} />;
}

export function ModePicker(props: { mode: Mode; onMode: (mode: Mode) => void }): ReactNode {
  const { t } = useI18n();
  return (
    <Select
      label={t('Display')}
      value={props.mode}
      onValue={props.onMode}
      options={[
        { value: 'system', label: t('As my device') },
        { value: 'light', label: t('Light') },
        { value: 'dark', label: t('Dark') },
        { value: 'high_contrast', label: t('High contrast') },
      ]}
    />
  );
}

/** Shown when the server cannot be read at all. */
export function Unavailable({ onRetry }: { onRetry: () => void }): ReactNode {
  const { t } = useI18n();
  const [tried, setTried] = useState(false);
  return (
    <div className="page stack">
      <h1>{t('The support is not reachable')}</h1>
      <Note kind="warning">{t('Check your connection, then try again.')}</Note>
      <Button
        icon="refresh"
        busy={tried}
        onClick={() => {
          setTried(true);
          onRetry();
        }}
      >
        {t('Try again')}
      </Button>
    </div>
  );
}
