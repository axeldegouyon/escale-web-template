import type { ActionCard, AgentEvent, Schemas } from '@escale/sdk';

/** One line of the chat, in the order it came. */
export type Entry =
  | { kind: 'user'; id: string; text: string; files: string[] }
  | {
      kind: 'agent';
      id: string;
      text: string;
      done: boolean;
      sources: Schemas['AnswerSource'][];
      rating: boolean | null;
    }
  | { kind: 'tool'; id: string; title: string; status: 'started' | 'done' | 'failed' }
  | { kind: 'action'; id: string; action: ActionCard }
  | { kind: 'handover'; id: string; ticketId: string | null; ticketLabel: string | null }
  | { kind: 'contact'; id: string }
  | { kind: 'error'; id: string; text: string };

/** Puts an entry in the place of the one with its ID, or at the end. */
function put(entries: readonly Entry[], entry: Entry): Entry[] {
  const index = entries.findIndex((item) => item.kind === entry.kind && item.id === entry.id);
  return index < 0 ? [...entries, entry] : entries.with(index, entry);
}

/** Adds what an event brings to the chat. */
export function addEvent(entries: readonly Entry[], event: AgentEvent): readonly Entry[] {
  switch (event.type) {
    case 'text': {
      const { messageId: id, text } = event;
      const old = entries.find((item) => item.kind === 'agent' && item.id === id);
      const before = old?.kind === 'agent' ? old.text : '';
      return put(entries, {
        ...{ kind: 'agent', id, text: before + text },
        ...{ done: false, sources: [], rating: null },
      });
    }
    case 'message':
      // The final text: the guards may have changed what was streamed
      return put(entries, {
        ...{ kind: 'agent', id: event.messageId, text: event.text },
        ...{ done: true, sources: event.sources, rating: null },
      });
    case 'tool_progress':
      return put(entries, {
        ...{ kind: 'tool', id: event.callId, title: event.title, status: event.status },
      });
    case 'action':
      // The call now waits for a decision, which the card shows in the place of its progress
      return put(
        entries.filter((entry) => entry.kind !== 'tool' || entry.status !== 'started'),
        { kind: 'action', id: event.action.id, action: event.action },
      );
    case 'handover':
      if (event.contact) return put(entries, { kind: 'contact', id: 'contact' });
      return put(entries, {
        ...{ kind: 'handover', id: event.ticketId ?? 'ticket' },
        ...{ ticketId: event.ticketId, ticketLabel: event.ticketLabel },
      });
    case 'error':
      return [...entries, { kind: 'error', id: crypto.randomUUID(), text: event.message }];
    default:
      return entries;
  }
}

/** Ends what an interrupted answer left open, so that nothing seems to go on. */
export function settle(entries: readonly Entry[]): Entry[] {
  return entries.map((entry) => {
    if (entry.kind === 'agent' && !entry.done) return { ...entry, done: true };
    if (entry.kind === 'tool' && entry.status === 'started') return { ...entry, status: 'failed' };
    return entry;
  });
}
