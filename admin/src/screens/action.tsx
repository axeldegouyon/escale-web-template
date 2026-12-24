import type { ReactNode } from 'react';
import { ActionView } from '../../../shared/src/chat/action-view.tsx';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Await, ErrorNote } from '../../../shared/src/ui.tsx';
import type { ScreenProps } from '../layout.tsx';
import { useChange, useSession } from '../session.tsx';
import { ApprovalCard } from './approval-card.tsx';

/** One action, reached from the link an outside client or an email gives. */
export default function Action({ parts }: ScreenProps): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const id = parts[0] ?? '';
  const path = { id };
  const action = useLoad(() => client.call('getAction', { path }), id);
  const decide = useChange(async (operation: 'confirmAction' | 'cancelAction') => {
    for await (const event of client.stream(operation, { path, body: {} })) void event;
    action.reload();
  });
  return (
    <div className="stack">
      <h1>{t('Decide on an action')}</h1>
      <Await state={action}>
        {(card) =>
          card.status === 'proposed' ? (
            <ActionView
              action={card}
              busy={decide.busy}
              onConfirm={() => void decide.run('confirmAction')}
              onCancel={() => void decide.run('cancelAction')}
            />
          ) : (
            <ApprovalCard action={card} onChange={action.reload} />
          )
        }
      </Await>
      <ErrorNote error={decide.error} />
    </div>
  );
}
