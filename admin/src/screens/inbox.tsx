import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useFollow, useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import { StatusBadge, useTicketStatus } from '../../../shared/src/tickets.tsx';
import { Badge, Select, TextField } from '../../../shared/src/ui.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Pages, Tabs } from '../parts.tsx';
import { useSession } from '../session.tsx';

const TABS = ['waiting', 'approvals', 'overdue', 'all'] as const;
type Tab = (typeof TABS)[number];

/** The tickets of the team, the ones that wait for a person first. */
export default function Inbox({ query }: ScreenProps): ReactNode {
  const { client, me } = useSession();
  const { t, pick } = useI18n();
  const statuses = useTicketStatus();
  const tab = TABS.find((name) => name === query.get('tab')) ?? 'waiting';
  const assignee = query.get('assignee') ?? '';
  const status = query.get('status') ?? '';
  const categoryId = query.get('categoryId') ?? '';
  const topicId = query.get('topicId') ?? '';
  const customerId = query.get('customerId') ?? '';
  const q = query.get('q') ?? '';
  const [round, setRound] = useState(0);
  const counts = useLoad(() => client.call('getInboxCounts'), String(round));
  const categories = useLoad(() => client.call('listCategories'));
  const staff = useLoad(() => client.call('listStaff'));
  useFollow(
    (onChange, signal) => client.follow('inbox', onChange, signal),
    () => setRound((value) => value + 1),
    'inbox',
  );
  const go = (changes: Record<string, string>): void => {
    const next = new URLSearchParams(query);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    navigate(`/inbox?${next.toString()}`);
  };
  const names: Record<Tab, string> = {
    waiting: t('Waiting for a person'),
    approvals: t('Waiting for an approval'),
    overdue: t('Late'),
    all: t('All'),
  };
  const filters = { tab, assignee, status, categoryId, topicId, customerId, q };
  const wanted = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
  return (
    <div className="stack">
      <h1>{t('Inbox')}</h1>
      <Tabs
        label={t('Inbox')}
        current={tab}
        tabs={TABS.map((key) => {
          const count = key === 'all' ? null : counts.data?.[key];
          return {
            key,
            path: `/inbox?tab=${key}`,
            label: count ? `${names[key]} (${count})` : names[key],
          };
        })}
      />
      <div className="row end">
        <form
          className="grow"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            go({ q: String(new FormData(event.currentTarget).get('q') ?? '') });
          }}
        >
          <TextField label={t('Search')} name="q" type="search" defaultValue={q} key={q} />
        </form>
        <Select
          label={t('Status')}
          value={status}
          onValue={(value) => go({ status: value })}
          options={[
            { value: '', label: t('Any') },
            ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Select
          label={t('Category')}
          value={categoryId}
          onValue={(value) => go({ categoryId: value })}
          options={[
            { value: '', label: t('Any') },
            ...(categories.data?.items ?? []).map(({ id, key, labels }) => ({
              value: id,
              label: pick(labels, key),
            })),
          ]}
        />
        <Select
          label={t('Assigned to')}
          value={assignee}
          onValue={(value) => go({ assignee: value })}
          options={[
            { value: '', label: t('Anybody') },
            { value: me.id, label: t('Me') },
            ...(staff.data?.items ?? [])
              .filter(({ id, active }) => active && id !== me.id)
              .map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      </div>
      <Pages
        filter={`${JSON.stringify(wanted)} ${round}`}
        load={(cursor) =>
          client.call('listTickets', {
            query: { ...wanted, limit: 50, ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(tickets) => <TicketTable tickets={tickets} />}
      </Pages>
    </div>
  );
}

/** A list of tickets, as the team sees them. */
export function TicketTable({ tickets }: { tickets: Schemas['Ticket'][] }): ReactNode {
  const { t, ago } = useI18n();
  return (
    <div className="table-scroll" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th>{t('Ticket')}</th>
            <th>{t('Customer')}</th>
            <th>{t('Status')}</th>
            <th>{t('Assigned to')}</th>
            <th>{t('Waiting since')}</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map(({ staff, ...ticket }) => (
            <tr key={ticket.id}>
              <th scope="row">
                <a href={`#/tickets/${ticket.id}`}>{ticket.subject ?? t('No subject')}</a>
                <br />
                <span className="muted small">
                  {ticket.label} · {ago(ticket.updatedAt)}
                </span>
              </th>
              <td>{staff?.customer?.name ?? staff?.customer?.email ?? '–'}</td>
              <td>
                <StatusBadge status={ticket.status} />{' '}
                {staff?.overdue && <Badge kind="bad">{t('Late')}</Badge>}{' '}
                {(staff?.pendingApprovals ?? 0) > 0 && (
                  <Badge kind="warning">{t('To approve')}</Badge>
                )}
              </td>
              <td>{staff?.assigneeName ?? '–'}</td>
              <td>{staff?.waitingSince ? ago(staff.waitingSince) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
