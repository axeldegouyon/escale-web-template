import type { EscaleClient, Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { ActionView } from '../../shared/src/chat/action-view.tsx';
import { FilePicker, Sources } from '../../shared/src/chat/chat-view.tsx';
import { useAction, useFollow, useLoad } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { Markdown } from '../../shared/src/markdown.tsx';
import { AttachmentLink, StatusBadge } from '../../shared/src/tickets.tsx';
import { Await, Button, ErrorNote, Note, TextArea } from '../../shared/src/ui.tsx';
import { useOwnStatus } from './own-status.ts';

type Details = Schemas['TicketDetails'];
interface Props {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  id: string;
}

/** A ticket from its first message to its end, as its customer sees it. */
export function TicketPage(props: Props): ReactNode {
  const { client, id } = props;
  const details = useLoad(() => client.call('getTicket', { path: { id } }), id);
  useFollow(
    (onChange, signal) => client.follow({ ticketId: id }, onChange, signal),
    details.reload,
    id,
  );
  return (
    <div className="page stack">
      <Await state={details}>
        {(data) => <Ticket {...props} data={data} onChange={details.reload} />}
      </Await>
    </div>
  );
}

function Ticket(props: Props & { data: Details; onChange: () => void }): ReactNode {
  const { client, data, onChange } = props;
  const { ticket, messages, actions, attachments } = data;
  const { t, date } = useI18n();
  const status = useOwnStatus();
  const setStatus = useAction(async (next: Schemas['TicketStatus']) => {
    await client.call('setTicketStatus', { path: { id: ticket.id }, body: { status: next } });
    onChange();
  });
  const decide = useAction(async (operation: 'confirmAction' | 'cancelAction', id: string) => {
    // The events go to nobody here: the page reads the ticket again
    for await (const event of client.stream(operation, { path: { id }, body: {} })) void event;
    onChange();
  });
  const over = ticket.status === 'closed';
  return (
    <>
      <div className="row">
        <h1 className="grow">{ticket.subject ?? t('No subject')}</h1>
        <StatusBadge status={ticket.status} label={status[ticket.status]} />
      </div>
      <p className="muted small">
        {ticket.label} · {t('Opened on {date}', { date: date(ticket.createdAt) })}
      </p>
      {actions.map((action) => (
        <ActionView
          key={action.id}
          action={action}
          busy={decide.busy}
          onConfirm={() => void decide.run('confirmAction', action.id)}
          onCancel={() => void decide.run('cancelAction', action.id)}
        />
      ))}
      <ErrorNote error={decide.error} />
      <ol className="thread">
        {messages.map((message) => (
          <li
            key={message.id}
            className={`post ${message.author}`}
            data-ai-generated={message.aiGenerated || undefined}
          >
            <header>
              <strong>
                {message.author === 'customer' ? t('You') : (message.authorName ?? t('Agent'))}
              </strong>
              {message.aiGenerated && (
                <abbr title={t('Written by artificial intelligence')}>{t('AI')}</abbr>
              )}
              <time className="muted" dateTime={message.createdAt}>
                {date(message.createdAt)}
              </time>
            </header>
            <Markdown text={message.body} />
            <Sources sources={message.sources} />
            {attachments
              .filter((file) => file.messageId === message.id)
              .map((file) => (
                <AttachmentLink key={file.id} client={client} file={file} />
              ))}
          </li>
        ))}
      </ol>
      {over ? (
        <Note>
          {t('This ticket is closed. Write to the team again if you need more help.')}{' '}
          <a href="#/tickets/new">{t('Write to the team')}</a>
        </Note>
      ) : (
        <ReplyForm {...props} />
      )}
      <div className="row">
        {(ticket.status === 'open' || ticket.status === 'waiting_for_customer') && (
          <Button icon="check" busy={setStatus.busy} onClick={() => void setStatus.run('solved')}>
            {t('My problem is solved')}
          </Button>
        )}
        {ticket.status === 'solved' && (
          <Button icon="refresh" busy={setStatus.busy} onClick={() => void setStatus.run('open')}>
            {t('Reopen it')}
          </Button>
        )}
        {!over && (
          <a className="button" href={`#/chat/${ticket.id}`}>
            {t('Ask the agent about it')}
          </a>
        )}
      </div>
      <ErrorNote error={setStatus.error} />
      {(ticket.status === 'solved' || over) && <RateTicket {...props} />}
    </>
  );
}

function ReplyForm(props: Props & { data: Details; onChange: () => void }): ReactNode {
  const { client, config, data, onChange } = props;
  const { t } = useI18n();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<Schemas['Attachment'][]>([]);
  const upload = useAction(async (list: File[]) => {
    for (const file of list) {
      const added = await client.call('uploadAttachment', { file, fileName: file.name });
      setFiles((items) => [...items, added]);
    }
  });
  const reply = useAction(async () => {
    const attachmentIds = files.map((file) => file.id);
    await client.call('replyToTicket', {
      path: { id: data.ticket.id },
      body: { body, attachmentIds },
    });
    setBody('');
    setFiles([]);
    onChange();
  });
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void reply.run();
      }}
    >
      <TextArea
        label={t('Your answer')}
        required
        maxLength={10_000}
        value={body}
        onText={setBody}
      />
      {files.map((file) => (
        <p key={file.id} className="file">
          {file.fileName}
        </p>
      ))}
      <ErrorNote error={upload.error ?? reply.error} />
      <div className="row">
        <Button kind="primary" type="submit" icon="send" busy={reply.busy} disabled={upload.busy}>
          {t('Send')}
        </Button>
        <FilePicker
          files={config.attachments}
          busy={upload.busy}
          onFiles={(list) => void upload.run(list)}
        />
      </div>
    </form>
  );
}

function RateTicket(props: Props & { data: Details; onChange: () => void }): ReactNode {
  const { client, data, onChange } = props;
  const { t } = useI18n();
  const [comment, setComment] = useState('');
  const rate = useAction(async (helpful: boolean) => {
    const body = { helpful, ...(comment.trim() ? { comment: comment.trim() } : {}) };
    await client.call('rateTicket', { path: { id: data.ticket.id }, body });
    onChange();
  });
  if (data.rating) return <Note kind="good">{t('Thank you for your opinion.')}</Note>;
  return (
    <section className="panel stack">
      <h2>{t('Were you helped well?')}</h2>
      <TextArea
        label={t('Tell us more (optional)')}
        maxLength={1000}
        rows={2}
        value={comment}
        onText={setComment}
      />
      <div className="row">
        <Button icon="up" busy={rate.busy} onClick={() => void rate.run(true)}>
          {t('Yes')}
        </Button>
        <Button icon="down" busy={rate.busy} onClick={() => void rate.run(false)}>
          {t('No')}
        </Button>
      </div>
      <ErrorNote error={rate.error} />
    </section>
  );
}
