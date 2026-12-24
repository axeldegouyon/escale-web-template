import type { ChatOptions, EscaleClient, Schemas } from '@escale/sdk';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAction } from '../hooks.ts';
import { useI18n } from '../i18n.tsx';
import { Markdown, safeUrl } from '../markdown.tsx';
import { Button, ErrorNote, Icon } from '../ui.tsx';
import { ActionView } from './action-view.tsx';
import type { Entry } from './transcript.ts';
import { useChat, type ChatState } from './use-chat.ts';

export interface ChatViewProps {
  client: EscaleClient;
  options: ChatOptions;
  storageKey: string | null;
  title: string;
  /** Questions to start with. */
  examples: readonly string[];
  /** Lets the person send files; only somebody with an account can. */
  files: Schemas['PublicConfig']['attachments'] | null;
  /** True for a customer, who can ask for a person and rate the answers. */
  forCustomer: boolean;
  stepUp?: () => Promise<boolean>;
  /** Opens the ticket that a person answers. */
  onTicket: (id: string) => void;
  /** Shows the form that a visitor leaves a message with. */
  contact?: ReactNode;
}

/** The chat with an agent. */
export function ChatView(props: ChatViewProps): ReactNode {
  const { title, examples, files, forCustomer, onTicket, contact } = props;
  const { t } = useI18n();
  const chat = useChat(props);
  const end = useRef<HTMLDivElement>(null);
  const { entries, conversation, busy } = chat;
  const last = entries.at(-1);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [entries, conversation?.status]);
  const writing = last?.kind === 'agent' && !last.done;

  return (
    <div className="chat">
      <div className="chat-log" role="log" aria-label={t('Conversation')} aria-busy={busy}>
        {entries.length === 0 && (
          <div className="chat-start">
            <h1>{title}</h1>
            <p>{t('An AI agent answers you. Check what matters, it can be wrong.')}</p>
            <ul>
              {examples.map((example) => (
                <li key={example}>
                  <Button disabled={busy} onClick={() => void chat.send(example)}>
                    {example}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {entries.map((entry) => (
          <Line
            key={`${entry.kind}-${entry.id}`}
            entry={entry}
            chat={chat}
            canRate={forCustomer}
            onTicket={onTicket}
            contact={contact}
          />
        ))}
        {busy && !writing && (
          <p className="thinking" role="status">
            <span className="visually-hidden">{t('The agent is working…')}</span>
          </p>
        )}
        {conversation?.status === 'asking_resolution' && !busy && (
          <section className="resolution" aria-label={t('Did this solve it?')}>
            <h3>{t('Did this solve it?')}</h3>
            <Button kind="primary" icon="check" onClick={() => void chat.resolve(true)}>
              {t('Yes')}
            </Button>
            <Button onClick={() => void chat.resolve(false)}>{t('Not yet')}</Button>
          </section>
        )}
        {conversation?.status === 'closed' && !busy && (
          <section className="resolution">
            <p>{t('This conversation is over.')}</p>
            <Button kind="primary" onClick={chat.restart}>
              {t('Start a new one')}
            </Button>
          </section>
        )}
        <ErrorNote error={chat.error} />
        <div ref={end} />
      </div>
      <Composer chat={chat} files={files} client={props.client}>
        {forCustomer && entries.length > 0 && !conversation?.ticketId && (
          <Button
            kind="quiet"
            icon="person"
            disabled={busy || conversation === null || conversation.status === 'closed'}
            onClick={() => void chat.handOver()}
          >
            {t('Talk to a person')}
          </Button>
        )}
        {contact && !forCustomer && !entries.some((entry) => entry.kind === 'contact') && (
          <Button kind="quiet" icon="person" disabled={busy} onClick={chat.leaveMessage}>
            {t('Talk to a person')}
          </Button>
        )}
        {entries.length > 0 && (
          <Button kind="quiet" icon="refresh" onClick={chat.restart}>
            {t('New conversation')}
          </Button>
        )}
      </Composer>
    </div>
  );
}

function Line(props: {
  entry: Entry;
  chat: ChatState;
  canRate: boolean;
  onTicket: (id: string) => void;
  contact: ReactNode;
}): ReactNode {
  const { entry, chat, canRate, onTicket, contact } = props;
  const { t } = useI18n();
  switch (entry.kind) {
    case 'user':
      return (
        <article className="message mine">
          <h3 className="visually-hidden">{t('You')}</h3>
          <p className="typed">{entry.text}</p>
          {entry.files.map((name) => (
            <p key={name} className="file">
              <Icon name="attach" /> {name}
            </p>
          ))}
        </article>
      );
    case 'agent':
      return (
        <article className="message" data-ai-generated="true">
          <h3>
            {t('Agent')} <abbr title={t('Written by artificial intelligence')}>{t('AI')}</abbr>
          </h3>
          <Markdown text={entry.text} />
          <Sources sources={entry.sources} />
          {canRate && entry.done && (
            <div className="rating" role="group" aria-label={t('Was this helpful?')}>
              <Button
                kind="quiet"
                icon="up"
                aria-label={t('Helpful')}
                aria-pressed={entry.rating === true}
                disabled={chat.busy}
                onClick={() => void chat.rate(entry.id, true)}
              />
              <Button
                kind="quiet"
                icon="down"
                aria-label={t('Not helpful')}
                aria-pressed={entry.rating === false}
                disabled={chat.busy}
                onClick={() => void chat.rate(entry.id, false)}
              />
            </div>
          )}
        </article>
      );
    case 'tool':
      return (
        <p className={`tool ${entry.status}`}>
          <Icon name={entry.status === 'failed' ? 'close' : 'check'} />
          {entry.title}
          {entry.status === 'started' && '…'}
          {entry.status === 'failed' && ` – ${t('not done')}`}
        </p>
      );
    case 'action':
      return (
        <ActionView
          action={entry.action}
          busy={chat.busy}
          onConfirm={() => void chat.confirm(entry.id)}
          onCancel={() => void chat.cancel(entry.id)}
        />
      );
    case 'handover':
      return (
        <section className="resolution">
          <h3>{t('A person takes over')}</h3>
          <p>{t('They answer in your ticket {label}.', { label: entry.ticketLabel ?? '' })}</p>
          {entry.ticketId && (
            <Button icon="ticket" onClick={() => onTicket(entry.ticketId!)}>
              {t('Open the ticket')}
            </Button>
          )}
        </section>
      );
    case 'contact':
      return contact;
    case 'error':
      return (
        <p className="note error" role="alert">
          {entry.text}
        </p>
      );
  }
}

/** Lists the documents behind an answer. */
export function Sources({ sources }: { sources: Schemas['AnswerSource'][] }): ReactNode {
  const { t } = useI18n();
  if (sources.length === 0) return null;
  return (
    <p className="sources">
      {t('Sources:')}{' '}
      {sources.map((source, index) => (
        <span key={source.documentId}>
          {index > 0 && ', '}
          {source.url && safeUrl(source.url) ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a>
          ) : (
            source.title
          )}
        </span>
      ))}
    </p>
  );
}

const MAX_TEXT = 8_000;

function Composer(props: {
  chat: ChatState;
  client: EscaleClient;
  files: ChatViewProps['files'];
  children: ReactNode;
}): ReactNode {
  const { chat, client, files, children } = props;
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [attached, setAttached] = useState<{ id: string; name: string }[]>([]);
  const upload = useAction(async (list: File[]) => {
    for (const file of list) {
      const { id, fileName } = await client.call('uploadAttachment', { file, fileName: file.name });
      setAttached((items) => [...items, { id, name: fileName }]);
    }
  });
  const closed = chat.conversation?.status === 'closed';
  const canSend = text.trim() !== '' && !chat.busy && !upload.busy && !closed;
  const send = (): void => {
    if (!canSend) return;
    void chat.send(text.trim(), attached);
    setText('');
    setAttached([]);
  };
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <ErrorNote error={upload.error} />
      {attached.length > 0 && (
        <ul className="attached">
          {attached.map((file) => (
            <li key={file.id}>
              {file.name}
              <Button
                kind="quiet"
                icon="close"
                aria-label={t('Remove {name}', { name: file.name })}
                onClick={() => setAttached((items) => items.filter((item) => item !== file))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="composer-row">
        <textarea
          aria-label={t('Your message')}
          placeholder={t('Write your message')}
          rows={1}
          maxLength={MAX_TEXT}
          value={text}
          disabled={closed}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter also ends a word in the input methods of some languages
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
        />
        {chat.busy ? (
          <Button icon="close" aria-label={t('Stop')} onClick={chat.stop} />
        ) : (
          <Button
            kind="primary"
            icon="send"
            type="submit"
            aria-label={t('Send')}
            disabled={!canSend}
          />
        )}
      </div>
      <div className="composer-tools">
        {files && (
          <FilePicker
            files={files}
            busy={upload.busy || chat.busy || closed}
            onFiles={(list) => void upload.run(list)}
          />
        )}
        {children}
      </div>
    </form>
  );
}

/** Chooses files of the kinds the server takes. */
export function FilePicker(props: {
  files: Schemas['PublicConfig']['attachments'];
  busy: boolean;
  onFiles: (files: File[]) => void;
}): ReactNode {
  const { files, busy, onFiles } = props;
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={files.extensions.map((extension) => `.${extension}`).join(',')}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      <Button kind="quiet" icon="attach" busy={busy} onClick={() => input.current?.click()}>
        {t('Add a file')}
      </Button>
    </>
  );
}
