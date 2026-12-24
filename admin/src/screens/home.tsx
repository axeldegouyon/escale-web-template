import { useMemo, type ReactNode } from 'react';
import { ChatView } from '../../../shared/src/chat/chat-view.tsx';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import { useSession } from '../session.tsx';

/** The chat with the admin agent. */
export function Home(): ReactNode {
  const { client, config, me, isAdmin, stepUp } = useSession();
  const { t, language } = useI18n();
  const options = useMemo(() => ({ language }), [language]);
  return (
    <ChatView
      client={client}
      options={options}
      storageKey={`escale.chat.${me.id}`}
      title={t('What do you want to do?')}
      examples={
        isAdmin
          ? [
              t('Which tickets wait for a person?'),
              t('What did the agents fail to answer this week?'),
              t('Draft a help article about returns'),
            ]
          : [t('Which tickets wait for a person?'), t('Which actions wait for an approval?')]
      }
      files={config.attachments}
      forCustomer={false}
      stepUp={stepUp}
      onTicket={(id) => navigate(`/tickets/${id}`)}
    />
  );
}
