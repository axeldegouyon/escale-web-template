import {
  Chat,
  EscaleError,
  type AgentEvent,
  type ChatOptions,
  type EscaleClient,
  type SavedChat,
} from '@escale/sdk';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../analytics/context.ts';
import { addEvent, settle, type Entry } from './transcript.ts';

interface Kept {
  saved: SavedChat;
  entries: readonly Entry[];
}

export interface ChatSetup {
  client: EscaleClient;
  options: ChatOptions;
  /** Name under which the browser keeps the chat until the tab closes; null keeps nothing. */
  storageKey: string | null;
  /** Proves the identity again; the answer tells whether the person did. */
  stepUp?: () => Promise<boolean>;
}

export interface ChatState {
  entries: readonly Entry[];
  conversation: SavedChat['conversation'] | null;
  busy: boolean;
  error: unknown;
  send(text: string, files?: { id: string; name: string }[]): Promise<void>;
  confirm(actionId: string): Promise<void>;
  cancel(actionId: string): Promise<void>;
  resolve(solved: boolean): Promise<void>;
  handOver(): Promise<void>;
  /** Shows the contact form, for a visitor who has no tickets. */
  leaveMessage(): void;
  rate(messageId: string, helpful: boolean): Promise<void>;
  restart(): void;
  stop(): void;
}

/** Reads the chat of this tab, unless its state is too old for the server. */
function read(key: string | null): Kept | null {
  if (!key) return null;
  try {
    const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Kept | null;
    if (!kept || Date.parse(kept.saved.conversation.expiresAt) < Date.now()) return null;
    return { ...kept, entries: settle(kept.entries) };
  } catch {
    return null;
  }
}

function write(key: string | null, kept: Kept | null): void {
  if (!key) return;
  try {
    if (kept) sessionStorage.setItem(key, JSON.stringify(kept));
    else sessionStorage.removeItem(key);
  } catch {
    // The chat then lasts until the page closes
  }
}

/** Runs one conversation: it opens with the first message, and is kept until the tab closes. */
export function useChat({ client, options, storageKey, stepUp }: ChatSetup): ChatState {
  const analytics = useAnalytics();
  const [first] = useState(() => read(storageKey));
  const [entries, setEntries] = useState<readonly Entry[]>(first?.entries ?? []);
  const [conversation, setConversation] = useState(first?.saved.conversation ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const chat = useRef<Chat | null>(null);
  const kept = useRef(first?.saved ?? null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (chat.current && !busy) write(storageKey, { saved: chat.current.save(), entries });
  }, [entries, busy, storageKey]);
  // The answer stops with the page that shows it
  useEffect(() => () => abort.current?.abort(), []);

  const opened = async (): Promise<Chat> => {
    if (chat.current) return chat.current;
    if (kept.current) {
      chat.current = Chat.restore(client, kept.current, options.tools);
    } else {
      chat.current = await client.startChat(options);
      analytics.event('chat_started');
    }
    return chat.current;
  };

  /** Runs a step of the conversation, and asks for a new proof of identity when it needs one. */
  const step = async (work: (chat: Chat, signal: AbortSignal) => Promise<void>): Promise<void> => {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError(null);
    try {
      const current = await opened();
      try {
        await work(current, controller.signal);
      } catch (reason) {
        const needsProof = reason instanceof EscaleError && reason.code === 'step_up_required';
        if (!needsProof || !stepUp || !(await stepUp())) throw reason;
        await work(current, controller.signal);
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason);
    } finally {
      setEntries(settle);
      if (chat.current) setConversation(chat.current.conversation);
      setBusy(false);
    }
  };
  const show = async (events: AsyncIterable<AgentEvent>): Promise<void> => {
    for await (const event of events) {
      if (event.type === 'handover' && !event.contact) analytics.event('handed_over');
      setEntries((list) => addEvent(list, event));
    }
  };

  return {
    entries,
    conversation,
    busy,
    error,
    send(text, files = []) {
      const entry: Entry = {
        ...{ kind: 'user', id: crypto.randomUUID(), text },
        files: files.map((file) => file.name),
      };
      setEntries((list) => [...list, entry]);
      const attachmentIds = files.map((file) => file.id);
      return step((current, signal) => show(current.send(text, { attachmentIds, signal })));
    },
    confirm: (id) =>
      step(async (current, signal) => {
        await show(current.confirm(id, signal));
        analytics.event('action_confirmed');
      }),
    cancel: (id) => step((current, signal) => show(current.cancel(id, signal))),
    resolve: (solved) =>
      step(async (current) => {
        await current.answerResolution(solved);
        analytics.event('conversation_resolved', { solved });
      }),
    handOver: () =>
      step(async (current) => {
        const ticket = await current.requestHandover();
        analytics.event('handed_over');
        setEntries((list) => addEvent(list, { type: 'handover', contact: false, ...ticket }));
      }),
    leaveMessage() {
      const event = { type: 'handover', contact: true, ticketId: null, ticketLabel: null } as const;
      setEntries((list) => addEvent(list, event));
    },
    rate: (messageId, helpful) =>
      step(async (current) => {
        await current.rate(messageId, helpful);
        analytics.event('answer_rated', { helpful });
        setEntries((list) =>
          list.map((entry) =>
            entry.kind === 'agent' && entry.id === messageId
              ? { ...entry, rating: helpful }
              : entry,
          ),
        );
      }),
    restart() {
      abort.current?.abort();
      write(storageKey, null);
      chat.current = null;
      kept.current = null;
      setEntries([]);
      setConversation(null);
      setError(null);
    },
    stop: useCallback(() => abort.current?.abort(), []),
  };
}
