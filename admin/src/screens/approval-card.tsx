import type { ActionCard } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { ActionView } from '../../../shared/src/chat/action-view.tsx';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Button, ErrorNote, TextField } from '../../../shared/src/ui.tsx';
import { useChange, useSession } from '../session.tsx';

/** An action with the decision of the team on it. */
export function ApprovalCard(props: { action: ActionCard; onChange: () => void }): ReactNode {
  const { action, onChange } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const approve = useChange(async () => {
    await client.call('approveAction', { path: { id: action.id } });
    onChange();
  });
  const reject = useChange(async () => {
    await client.call('rejectAction', { path: { id: action.id }, body: { reason } });
    onChange();
  });
  return (
    <ActionView action={action}>
      {action.ticketId && (
        <a href={`#/tickets/${action.ticketId}`}>{t('See the ticket behind it')}</a>
      )}
      {action.status === 'awaiting_approval' && (
        <div className="stack">
          <div className="row end">
            <Button
              kind={action.risk === 'destructive' ? 'danger' : 'primary'}
              icon="check"
              busy={approve.busy}
              disabled={reject.busy}
              onClick={() => void approve.run()}
            >
              {t('Approve')}
            </Button>
            <form
              className="row end grow"
              onSubmit={(event) => {
                event.preventDefault();
                void reject.run();
              }}
            >
              <div className="grow">
                <TextField
                  label={t('Reason of the refusal')}
                  required
                  maxLength={500}
                  value={reason}
                  onText={setReason}
                />
              </div>
              <Button type="submit" busy={reject.busy} disabled={approve.busy}>
                {t('Refuse')}
              </Button>
            </form>
          </div>
          <ErrorNote error={approve.error ?? reject.error} />
        </div>
      )}
    </ActionView>
  );
}
