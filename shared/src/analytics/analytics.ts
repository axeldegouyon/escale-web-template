/** What people do that is worth counting. None of it says who they are or what they wrote. */
export interface AnalyticsEvents {
  chat_started: undefined;
  answer_rated: { helpful: boolean };
  action_confirmed: undefined;
  handed_over: undefined;
  conversation_resolved: { solved: boolean };
  ticket_created: undefined;
  contact_sent: undefined;
}

export type EventName = keyof AnalyticsEvents;

/** Measures the use of an app. Implement it to send the figures to another system. */
export interface Analytics {
  /** Counts a view of a page, given by its pattern: `/tickets/:id`. */
  page(path: string): void;
  /** Counts an event on the page shown last. */
  event<N extends EventName>(name: N, ...data: EventData<N>): void;
}

export type EventData<N extends EventName> = AnalyticsEvents[N] extends undefined
  ? []
  : [data: AnalyticsEvents[N]];

/** Measures nothing. */
export const NO_ANALYTICS: Analytics = { page: () => undefined, event: () => undefined };

/** Pages of the customer app, by the parts of their address. */
const PAGES = ['/', '/chat/:id', '/tickets', '/tickets/new', '/tickets/:id'];

/** Gives the pattern of a page, so that no ID and no token of an address is ever sent. */
export function pagePattern(parts: readonly string[]): string {
  const path = `/${parts.join('/')}`;
  if (PAGES.includes(path)) return path;
  const pattern = `/${parts[0] ?? ''}/:id`;
  return parts.length === 2 && PAGES.includes(pattern) ? pattern : '/other';
}
