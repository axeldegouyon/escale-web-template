import { useState, type ReactNode } from 'react';
import { useFollow } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Pages, Tabs } from '../parts.tsx';
import { useSession } from '../session.tsx';
import { ApprovalCard } from './approval-card.tsx';

/** The actions that wait for a decision of the team, and the ones that ended. */
export default function Approvals({ query }: ScreenProps): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const [round, setRound] = useState(0);
  const status = query.get('status') ?? 'awaiting_approval';
  useFollow(
    (onChange, signal) => client.follow('inbox', onChange, signal),
    () => setRound((value) => value + 1),
    'approvals',
  );
  return (
    <div className="stack">
      <h1>{t('Approvals')}</h1>
      <Tabs
        label={t('Approvals')}
        current={status}
        tabs={[
          { key: 'awaiting_approval', path: '/approvals', label: t('To decide') },
          { key: 'executed', path: '/approvals?status=executed', label: t('Done') },
          { key: 'rejected', path: '/approvals?status=rejected', label: t('Refused') },
          { key: 'failed', path: '/approvals?status=failed', label: t('Failed') },
          { key: 'expired', path: '/approvals?status=expired', label: t('Expired') },
        ]}
      />
      <Pages
        filter={`${status} ${round}`}
        load={(cursor) =>
          client.call('listActions', {
            query: { status: status as 'executed', limit: 20, ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(actions, reload) =>
          actions.map((action) => (
            <ApprovalCard key={action.id} action={action} onChange={reload} />
          ))
        }
      </Pages>
    </div>
  );
}
