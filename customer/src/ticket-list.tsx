import type { EscaleClient } from '@escale/sdk';
import type { ReactNode } from 'react';
import { useLoad } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { StatusBadge } from '../../shared/src/tickets.tsx';
import { Await, Icon } from '../../shared/src/ui.tsx';
import { useOwnStatus } from './own-status.ts';

/** The tickets of the customer, the last one first. */
export function TicketList({ client }: { client: EscaleClient }): ReactNode {
  const { t, ago } = useI18n();
  const status = useOwnStatus();
  const tickets = useLoad(() => client.call('listTickets', { query: { limit: 100 } }));
  return (
    <div className="page stack">
      <div className="row">
        <h1 className="grow">{t('My tickets')}</h1>
        <a className="button" href="#/tickets/new">
          <Icon name="ticket" />
          {t('Write to the team')}
        </a>
      </div>
      <Await state={tickets}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="muted">
              {t('No ticket yet. Ask the agent first: it can open one for you.')}
            </p>
          ) : (
            <ul className="cards">
              {items.map((ticket) => (
                <li key={ticket.id}>
                  <a href={`#/tickets/${ticket.id}`}>
                    <strong>{ticket.subject ?? t('No subject')}</strong>
                    <span className="muted small">
                      {ticket.label} · {ago(ticket.updatedAt)}
                    </span>
                  </a>
                  <StatusBadge status={ticket.status} label={status[ticket.status]} />
                </li>
              ))}
            </ul>
          )
        }
      </Await>
    </div>
  );
}
