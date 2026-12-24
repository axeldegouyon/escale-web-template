import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { FilePicker, Sources } from '../../../shared/src/chat/chat-view.tsx';
import { useAction, useFollow, useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Markdown } from '../../../shared/src/markdown.tsx';
import { navigate } from '../../../shared/src/router.ts';
import { AttachmentLink, StatusBadge, useTicketStatus } from '../../../shared/src/tickets.tsx';
import {
  Await,
  Badge,
  Button,
  Checkbox,
  ErrorNote,
  Note,
  Select,
  TextArea,
  TextField,
} from '../../../shared/src/ui.tsx';
import type { ScreenProps } from '../layout.tsx';
import { useChange, useSession } from '../session.tsx';
import { ApprovalCard } from './approval-card.tsx';
import { RunTrace } from './run-trace.tsx';

type Details = Schemas['TicketDetails'];
interface PartProps {
  data: Details;
  reload: () => void;
}

/** One ticket with everything the team needs to answer it. */
export default function Ticket({ parts }: ScreenProps): ReactNode {
  const { client } = useSession();
  const id = parts[0] ?? '';
  const details = useLoad(() => client.call('getTicket', { path: { id } }), id);
  useFollow(
    (onChange, signal) => client.follow({ ticketId: id }, onChange, signal),
    details.reload,
    id,
  );
  return (
    <Await state={details}>
      {(data) => <TicketView key={id} data={data} reload={details.reload} />}
    </Await>
  );
}

function TicketView({ data, reload }: PartProps): ReactNode {
  const { t, date } = useI18n();
  const { ticket, actions, messages, runs = [], events, rating } = data;
  const { staff } = ticket;
  return (
    <div className="stack">
      <div className="row">
        <h1 className="grow">{ticket.subject ?? t('No subject')}</h1>
        <StatusBadge status={ticket.status} />
        {staff?.overdue && <Badge kind="bad">{t('Late')}</Badge>}
      </div>
      <p className="muted small">
        {ticket.label} · {t('Opened on {date}', { date: date(ticket.createdAt) })}
        {ticket.previousTicketId && (
          <>
            {' · '}
            <a href={`#/tickets/${ticket.previousTicketId}`}>{t('Previous ticket')}</a>
          </>
        )}
      </p>
      <div className="split">
        <div className="stack">
          {staff?.summary && (
            <Note>
              <strong>{t('Summary by the agent')}</strong>
              {staff.handoverReason && (
                <p>{t('Reason: {reason}', { reason: staff.handoverReason })}</p>
              )}
              <Markdown text={staff.summary} />
            </Note>
          )}
          {actions.map((action) => (
            <ApprovalCard key={action.id} action={action} onChange={reload} />
          ))}
          <ol className="thread">
            {messages.map((message) => (
              <li key={message.id}>
                <Message message={message} data={data} reload={reload} />
              </li>
            ))}
          </ol>
          {ticket.status !== 'closed' && <Reply data={data} reload={reload} />}
        </div>
        <aside className="stack">
          <Properties data={data} reload={reload} />
          {rating && (
            <section className="panel">
              <h2>{t('Opinion of the customer')}</h2>
              <p>{rating.helpful ? t('Helped well') : t('Not helped well')}</p>
              {rating.comment && <p className="muted">{rating.comment}</p>}
            </section>
          )}
          <section className="panel">
            <details>
              <summary>{t('What the agent did ({n})', { n: runs.length })}</summary>
              {runs.map((run) => (
                <RunTrace key={run.id} run={run} />
              ))}
            </details>
            <details>
              <summary>{t('History')}</summary>
              <ul className="thread">
                {events.map((event) => (
                  <li key={event.id} className="event">
                    {event.kind.replaceAll('_', ' ')} · {event.actor} · {date(event.createdAt)}
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Message(props: PartProps & { message: Schemas['TicketMessage'] }): ReactNode {
  const { message, data } = props;
  const { client } = useSession();
  const { t, date } = useI18n();
  if (message.draft) return <Draft {...props} />;
  const files = data.attachments.filter((file) => file.messageId === message.id);
  const authors = { customer: t('Customer'), support: t('Team'), ai_agent: t('Agent') };
  return (
    <article
      className={`post ${message.internal ? 'internal' : ''}`}
      data-ai-generated={message.aiGenerated || undefined}
    >
      <header>
        <strong>{message.authorName ?? authors[message.author]}</strong>
        {message.aiGenerated && (
          <abbr title={t('Written by artificial intelligence')}>{t('AI')}</abbr>
        )}
        {message.internal && <Badge kind="warning">{t('Internal note')}</Badge>}
        <time className="muted" dateTime={message.createdAt}>
          {date(message.createdAt)}
        </time>
      </header>
      <Markdown text={message.body} />
      <Sources sources={message.sources} />
      {files.map((file) => (
        <AttachmentLink key={file.id} client={client} file={file} />
      ))}
    </article>
  );
}

/** An answer the agent wrote for the team, which goes out only when a person sends it. */
function Draft(props: PartProps & { message: Schemas['TicketMessage'] }): ReactNode {
  const { message, data, reload } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const [body, setBody] = useState(message.body);
  const path = { id: data.ticket.id, messageId: message.id };
  const send = useChange(async () => {
    await client.call('sendDraft', { path, body: { body } });
    reload();
  });
  const drop = useChange(async () => {
    await client.call('dropDraft', { path });
    reload();
  });
  return (
    <article className="post internal stack" data-ai-generated="true">
      <TextArea
        label={t('Draft of the agent')}
        hint={t('The customer does not see it until you send it.')}
        rows={8}
        value={body}
        onText={setBody}
      />
      <Sources sources={message.sources} />
      <ErrorNote error={send.error ?? drop.error} />
      <div className="row">
        <Button
          kind="primary"
          icon="send"
          busy={send.busy}
          disabled={drop.busy || body.trim() === ''}
          onClick={() => void send.run()}
        >
          {t('Send to the customer')}
        </Button>
        <Button busy={drop.busy} disabled={send.busy} onClick={() => void drop.run()}>
          {t('Drop it')}
        </Button>
      </div>
    </article>
  );
}

function Reply({ data, reload }: PartProps): ReactNode {
  const { client, config } = useSession();
  const { t } = useI18n();
  const { id } = data.ticket;
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [files, setFiles] = useState<Schemas['Attachment'][]>([]);
  const [asked, setAsked] = useState(false);
  const saved = useLoad(() => client.call('listSavedReplies'));
  const upload = useAction(async (list: File[]) => {
    for (const file of list) {
      const added = await client.call('uploadAttachment', { file, fileName: file.name });
      setFiles((items) => [...items, added]);
    }
  });
  const insert = useAction(async (replyId: string) => {
    const text = await client.call('renderSavedReply', {
      path: { id: replyId },
      body: { ticketId: id },
    });
    setBody((old) => (old.trim() === '' ? text.body : `${old}\n\n${text.body}`));
  });
  const reply = useChange(async () => {
    const attachmentIds = files.map((file) => file.id);
    await client.call('replyToTicket', { path: { id }, body: { body, internal, attachmentIds } });
    setBody('');
    setFiles([]);
    reload();
  });
  const draft = useChange(async () => {
    await client.call('requestDraft', { path: { id } });
    setAsked(true);
  });
  return (
    <form
      className="panel stack"
      onSubmit={(event) => {
        event.preventDefault();
        void reply.run();
      }}
    >
      <TextArea
        label={internal ? t('Internal note') : t('Answer to the customer')}
        required
        rows={6}
        maxLength={10_000}
        value={body}
        onText={setBody}
      />
      {files.map((file) => (
        <p key={file.id} className="file">
          {file.fileName}
        </p>
      ))}
      <Checkbox
        label={t('Internal note: the customer never sees it')}
        checked={internal}
        onValue={setInternal}
      />
      <ErrorNote error={reply.error ?? upload.error ?? insert.error ?? draft.error} />
      {asked && <Note>{t('The agent writes a draft. It shows here in a moment.')}</Note>}
      <div className="row end">
        <Button kind="primary" type="submit" icon="send" busy={reply.busy} disabled={upload.busy}>
          {internal ? t('Add the note') : t('Send')}
        </Button>
        <FilePicker
          files={config.attachments}
          busy={upload.busy}
          onFiles={(list) => void upload.run(list)}
        />
        <Button kind="quiet" busy={draft.busy} disabled={asked} onClick={() => void draft.run()}>
          {t('Ask the agent for a draft')}
        </Button>
        {(saved.data?.items.length ?? 0) > 0 && (
          <Select
            label={t('Saved reply')}
            value=""
            disabled={insert.busy}
            onValue={(replyId) => void (replyId && insert.run(replyId))}
            options={[
              { value: '', label: t('Choose…') },
              ...saved.data!.items.map((item) => ({
                value: item.id,
                label: `${item.title} (${item.language})`,
              })),
            ]}
          />
        )}
      </div>
    </form>
  );
}

function Properties({ data, reload }: PartProps): ReactNode {
  const { client, me, isAdmin } = useSession();
  const { t, pick } = useI18n();
  const statuses = useTicketStatus();
  const { ticket } = data;
  const path = { id: ticket.id };
  const staff = useLoad(() => client.call('listStaff'));
  const categories = useLoad(() => client.call('listCategories'));
  const change = useChange(async (work: () => Promise<unknown>) => {
    await work();
    reload();
  });
  const customer = ticket.staff?.customer;
  const assignee = ticket.staff?.assigneeId ?? '';
  return (
    <section className="panel stack">
      <h2>{t('Customer')}</h2>
      {customer ? (
        <p>
          {customer.name ?? '–'}
          <br />
          {customer.email && <span className="muted">{customer.email}</span>}
          <br />
          <a href={`#/inbox?tab=all&customerId=${customer.id}`}>{t('All their tickets')}</a>
        </p>
      ) : (
        <p className="muted">{t('Erased')}</p>
      )}
      <Select
        label={t('Status')}
        value={ticket.status}
        disabled={change.busy}
        onValue={(status) =>
          void change.run(() => client.call('setTicketStatus', { path, body: { status } }))
        }
        options={(Object.keys(statuses) as Schemas['TicketStatus'][]).map((value) => ({
          value,
          label: statuses[value],
        }))}
      />
      <Select
        label={t('Assigned to')}
        value={assignee}
        disabled={change.busy}
        onValue={(value) =>
          void change.run(() =>
            client.call('assignTicket', { path, body: { staffId: value || null } }),
          )
        }
        options={[
          { value: '', label: t('Nobody') },
          ...(staff.data?.items ?? [{ id: me.id, name: me.name ?? '', active: true }])
            .filter((member) => member.active || member.id === assignee)
            .map((member) => ({ value: member.id, label: member.name })),
        ]}
      />
      <Select
        label={t('Category')}
        value={ticket.categoryId}
        disabled={change.busy}
        onValue={(categoryId) =>
          void change.run(() => client.call('updateTicket', { path, body: { categoryId } }))
        }
        options={(categories.data?.items ?? [{ id: ticket.categoryId, key: '', labels: {} }]).map(
          ({ id, key, labels }) => ({ value: id, label: pick(labels, key) }),
        )}
      />
      {isAdmin && <Merge data={data} />}
      <ErrorNote error={change.error} />
    </section>
  );
}

/** Puts this ticket into another one of the same customer. */
function Merge({ data }: { data: Details }): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const [label, setLabel] = useState('');
  const { ticket } = data;
  const customerId = ticket.staff?.customer?.id;
  const merge = useChange(async () => {
    const { items } = await client.call('listTickets', {
      query: { customerId: customerId!, limit: 100 },
    });
    const into = items.find((item) => item.label.toLowerCase() === label.trim().toLowerCase());
    if (!into) {
      setProblem(t('This customer has no such ticket'));
      return;
    }
    await client.call('mergeTicket', { path: { id: ticket.id }, body: { intoId: into.id } });
    navigate(`/tickets/${into.id}`);
  });
  const [problem, setProblem] = useState<string | undefined>();
  if (!customerId) return null;
  return (
    <details>
      <summary>{t('Merge into another ticket')}</summary>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          setProblem(undefined);
          void merge.run();
        }}
      >
        <TextField
          label={t('Number of the other ticket')}
          error={problem}
          required
          value={label}
          onText={setLabel}
        />
        <ErrorNote error={merge.error} />
        <Button type="submit" busy={merge.busy}>
          {t('Merge')}
        </Button>
      </form>
    </details>
  );
}
