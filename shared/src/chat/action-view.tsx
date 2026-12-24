import type { ActionCard } from '@escale/sdk';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n.tsx';
import { Badge, Button } from '../ui.tsx';

const TONES = {
  proposed: 'accent',
  confirmed: 'accent',
  awaiting_approval: 'warning',
  approved: 'accent',
  executed: 'good',
  rejected: 'neutral',
  expired: 'neutral',
  failed: 'bad',
} as const;

function useStatusLabels(): Record<ActionCard['status'], string> {
  const { t } = useI18n();
  return {
    proposed: t('Waiting for you'),
    confirmed: t('Confirmed'),
    awaiting_approval: t('Waiting for the team'),
    approved: t('Approved'),
    executed: t('Done'),
    rejected: t('Refused'),
    expired: t('Expired'),
    failed: t('Failed'),
  };
}

/** Shows a value of an action as text, whatever its type. */
export function showValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '–';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * Shows an action with the text Escale wrote from its real arguments, and never with the words of
 * the agent.
 */
export function ActionView(props: {
  action: ActionCard;
  busy?: boolean;
  onConfirm?: (() => void) | undefined;
  onCancel?: (() => void) | undefined;
  children?: ReactNode;
}): ReactNode {
  const { action, busy = false, onConfirm, onCancel, children } = props;
  const { t, date } = useI18n();
  const labels = useStatusLabels();
  const open = action.status === 'proposed';
  const changes = action.changes.filter(
    ({ before, after }) => showValue(before) !== showValue(after),
  );
  return (
    <section
      className={`action ${open ? 'open' : ''} ${action.risk}`}
      aria-label={action.title}
      data-action={action.id}
      data-status={action.status}
    >
      <header>
        <h3>{action.title}</h3>
        <Badge kind={TONES[action.status]}>{labels[action.status]}</Badge>
      </header>
      <p>{action.body}</p>
      {action.details.length > 0 && (
        <dl>
          {action.details.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {changes.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>{t('Field')}</th>
              <th>{t('Before')}</th>
              <th>{t('After')}</th>
            </tr>
          </thead>
          <tbody>
            {changes.map(({ field, before, after }) => (
              <tr key={field}>
                <th scope="row">{field.replaceAll('_', ' ')}</th>
                <td>
                  <del>{showValue(before)}</del>
                </td>
                <td>
                  <ins>{showValue(after)}</ins>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {action.rejectedReason && <p>{t('Reason: {reason}', { reason: action.rejectedReason })}</p>}
      {open && action.needsApproval && (
        <p className="field-hint">{t('A person of the team checks it before it runs.')}</p>
      )}
      {open && onConfirm && (
        <footer>
          <Button
            kind={action.risk === 'destructive' ? 'danger' : 'primary'}
            icon="check"
            disabled={busy}
            onClick={onConfirm}
          >
            {t('Confirm')}
          </Button>
          {onCancel && (
            <Button disabled={busy} onClick={onCancel}>
              {t('Do not do it')}
            </Button>
          )}
          <span className="field-hint">{t('Until {date}', { date: date(action.expiresAt) })}</span>
        </footer>
      )}
      {children}
    </section>
  );
}
