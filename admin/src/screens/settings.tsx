import type { ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Tabs } from '../parts.tsx';
import { useSession } from '../session.tsx';
import { General } from './settings/general.tsx';
import { Email } from './settings/email.tsx';
import { Host } from './settings/host.tsx';
import { Integrations } from './settings/integrations.tsx';
import { Look } from './settings/look.tsx';
import { Models } from './settings/models.tsx';
import { Privacy } from './settings/privacy.tsx';
import { Team } from './settings/team.tsx';
import { Categories, SavedReplies } from './settings/tickets.tsx';

/** The settings of the instance. The support role only has the saved replies. */
export default function Settings({ parts, query }: ScreenProps): ReactNode {
  const { t } = useI18n();
  const { isAdmin } = useSession();
  const pages = [
    ...(isAdmin
      ? [
          { key: 'general', label: t('General'), page: <General query={query} /> },
          { key: 'models', label: t('Models'), page: <Models /> },
          { key: 'email', label: t('Email'), page: <Email /> },
          { key: 'host', label: t('Your app'), page: <Host /> },
          { key: 'look', label: t('Look'), page: <Look /> },
          { key: 'team', label: t('Team'), page: <Team /> },
          { key: 'categories', label: t('Categories'), page: <Categories /> },
        ]
      : []),
    { key: 'replies', label: t('Saved replies'), page: <SavedReplies /> },
    ...(isAdmin
      ? [
          { key: 'integrations', label: t('Webhooks and API keys'), page: <Integrations /> },
          { key: 'privacy', label: t('Personal data'), page: <Privacy /> },
        ]
      : []),
  ];
  const current = pages.find(({ key }) => key === parts[0]) ?? pages[0]!;
  return (
    <div className="stack">
      <h1>{t('Settings')}</h1>
      <Tabs
        label={t('Settings')}
        current={current.key}
        tabs={pages.map(({ key, label }) => ({ key, label, path: `/settings/${key}` }))}
      />
      {current.page}
    </div>
  );
}
