import type { FromFrame, FromPage } from './protocol.ts';

export type Opening = Extract<FromPage, { escale: 'open' }>;

type Waiting = Map<string, (answer: { ok: boolean; value?: unknown }) => void>;

/** Longer than any page should need, so that the agent does not wait for ever. */
const ANSWER_TIMEOUT_MS = 30_000;

/** Talks with the page around the frame, when an administrator allowed its origin. */
export class PageBridge {
  readonly opening: Opening;
  readonly #origin: string;
  readonly #waiting: Waiting;

  private constructor(opening: Opening, origin: string, waiting: Waiting) {
    this.opening = opening;
    this.#origin = origin;
    this.#waiting = waiting;
  }

  /**
   * Waits for the page to present itself.
   * @throws Error when nobody allowed this page to show the widget.
   */
  static connect(allowedOrigins: readonly string[]): Promise<PageBridge> {
    return new Promise((resolve, reject) => {
      const waiting: Waiting = new Map();
      let bridge: PageBridge | null = null;
      addEventListener('message', (event: MessageEvent<FromPage>) => {
        const { data, origin } = event;
        if (event.source !== parent || typeof data?.escale !== 'string') return;
        if (!allowedOrigins.includes(origin)) {
          reject(new Error('This page is not allowed to show the chat'));
          return;
        }
        if (data.escale === 'open' && !bridge) {
          bridge = new PageBridge(data, origin, waiting);
          resolve(bridge);
        }
        if (data.escale === 'answer' && bridge && origin === bridge.#origin)
          waiting.get(data.id)?.(data);
      });
      // Nothing private here: the page is not known yet
      // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
      parent.postMessage({ escale: 'ready' } satisfies FromFrame, '*');
    });
  }

  close(): void {
    this.#post({ escale: 'close' });
  }

  /** Asks the page for a token of its customer. */
  async hostToken(): Promise<string> {
    const token = await this.#ask((id) => ({ escale: 'token', id }));
    if (typeof token !== 'string') throw new Error('The page gave no token');
    return token;
  }

  /** Runs a tool of the page. */
  runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    return this.#ask((id) => ({ escale: 'tool', id, name, args }));
  }

  #post(message: FromFrame): void {
    parent.postMessage(message, this.#origin);
  }

  #ask(message: (id: string) => FromFrame): Promise<unknown> {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish({ ok: false }), ANSWER_TIMEOUT_MS);
      const finish = (answer: { ok: boolean; value?: unknown }): void => {
        clearTimeout(timer);
        this.#waiting.delete(id);
        if (answer.ok) resolve(answer.value);
        else reject(new Error('The page did not answer'));
      };
      this.#waiting.set(id, finish);
      this.#post(message(id));
    });
  }
}
