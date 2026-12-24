import type { Schemas } from '@escale/sdk';
import { useI18n } from '../../shared/src/i18n.tsx';

/** Names the states of a ticket from the side of the customer. */
export function useOwnStatus(): Record<Schemas['TicketStatus'], string> {
  const { t } = useI18n();
  return {
    open: t('With the team'),
    waiting_for_customer: t('Waiting for your answer'),
    solved: t('Solved'),
    closed: t('Closed'),
  };
}
