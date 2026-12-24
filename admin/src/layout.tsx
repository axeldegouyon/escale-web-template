import { lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react';
import { useFollow, useLoad } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { useRoute } from '../../shared/src/router.ts';
import { Button, Icon, type IconName } from '../../shared/src/ui.tsx';
import { Home } from './screens/home.tsx';
import { useSession } from './session.tsx';

/** What a screen gets: the parts of the address after its name. */
export interface ScreenProps {
  parts: string[];
  query: URLSearchParams;
}
type Screen = ComponentType<ScreenProps>;

interface Entry {
  name: string;
  icon: IconName;
  label: string;
  screen: Screen;
  adminOnly?: boolean;
  /** Reached from other screens only. */
  hidden?: boolean;
}

const load = (read: () => Promise<{ default: Screen }>): Screen => lazy(read);
const SCREENS = {
  inbox: load(() => import('./screens/inbox.tsx')),
  tickets: load(() => import('./screens/ticket.tsx')),
  approvals: load(() => import('./screens/approvals.tsx')),
  actions: load(() => import('./screens/action.tsx')),
  agents: load(() => import('./screens/agents.tsx')),
  tools: load(() => import('./screens/tools.tsx')),
  connectors: load(() => import('./screens/connectors.tsx')),
  knowledge: load(() => import('./screens/knowledge.tsx')),
  simulations: load(() => import('./screens/simulations.tsx')),
  reports: load(() => import('./screens/reports.tsx')),
  audit: load(() => import('./screens/audit.tsx')),
  settings: load(() => import('./screens/settings.tsx')),
  account: load(() => import('./screens/account.tsx')),
};

/** Lists the screens. The server checks the role again on every call. */
function useScreens(): Entry[] {
  const { t } = useI18n();
  return [
    { name: 'inbox', icon: 'inbox', label: t('Inbox'), screen: SCREENS.inbox },
    { name: 'tickets', icon: 'ticket', label: t('Ticket'), screen: SCREENS.tickets, hidden: true },
    { name: 'approvals', icon: 'shield', label: t('Approvals'), screen: SCREENS.approvals },
    { name: 'actions', icon: 'shield', label: t('Action'), screen: SCREENS.actions, hidden: true },
    {
      ...{ name: 'agents', icon: 'person', label: t('Agents') },
      ...{ screen: SCREENS.agents, adminOnly: true },
    },
    { name: 'tools', icon: 'tool', label: t('Tools'), screen: SCREENS.tools, adminOnly: true },
    {
      ...{ name: 'connectors', icon: 'list', label: t('Connections') },
      ...{ screen: SCREENS.connectors, adminOnly: true },
    },
    {
      ...{ name: 'knowledge', icon: 'book', label: t('Knowledge') },
      ...{ screen: SCREENS.knowledge, adminOnly: true },
    },
    {
      ...{ name: 'simulations', icon: 'test', label: t('Simulations') },
      ...{ screen: SCREENS.simulations, adminOnly: true },
    },
    {
      ...{ name: 'reports', icon: 'chart', label: t('Reports') },
      ...{ screen: SCREENS.reports, adminOnly: true },
    },
    {
      ...{ name: 'audit', icon: 'check', label: t('Audit trail') },
      ...{ screen: SCREENS.audit, adminOnly: true },
    },
    { name: 'settings', icon: 'settings', label: t('Settings'), screen: SCREENS.settings },
    { name: 'account', icon: 'person', label: t('My account'), screen: SCREENS.account },
  ];
}

/** The frame of the admin app: the menu, and the screen of the address. */
export function Layout(): ReactNode {
  const { client, config, isAdmin, me } = useSession();
  const { t } = useI18n();
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const counts = useLoad(() => client.call('getInboxCounts'));
  useFollow((onChange, signal) => client.follow('inbox', onChange, signal), counts.reload, me.id);
  const [name, ...parts] = route.parts;
  const screens = useScreens().filter((screen) => isAdmin || !screen.adminOnly);
  const current = screens.find((screen) => screen.name === name);
  const badges: Record<string, number> = {
    inbox: counts.data?.waiting ?? 0,
    approvals: counts.data?.approvals ?? 0,
  };
  const isHome = name === undefined;
  return (
    <div className="admin">
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        {t('Skip to the content')}
      </a>
      <header className="side">
        <div className="side-top">
          <strong>{config.instanceName}</strong>
          <Button
            kind="quiet"
            icon="menu"
            className="menu-button"
            aria-label={t('Menu')}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          />
        </div>
        <nav aria-label={t('Main')} className={open ? 'open' : ''}>
          <a href="#/" aria-current={isHome ? 'page' : undefined} onClick={() => setOpen(false)}>
            <Icon name="chat" />
            {t('Assistant')}
          </a>
          {screens
            .filter((screen) => !screen.hidden)
            .map((screen) => (
              <a
                key={screen.name}
                href={`#/${screen.name}`}
                aria-current={screen === current ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon name={screen.icon} />
                {screen.label}
                {(badges[screen.name] ?? 0) > 0 && (
                  <span className="count">{badges[screen.name]}</span>
                )}
              </a>
            ))}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={isHome ? 'home' : ''}>
        <Suspense fallback={<p className="loading">{t('Loading…')}</p>}>
          {isHome ? (
            <Home />
          ) : current ? (
            <current.screen parts={parts} query={route.query} />
          ) : (
            <div className="stack">
              <h1>{t('This page does not exist')}</h1>
              <a href="#/">{t('Go to the assistant')}</a>
            </div>
          )}
        </Suspense>
      </main>
    </div>
  );
}
