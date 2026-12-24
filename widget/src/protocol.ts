/** Messages between the page of the host app and the frame of the chat. */
export type FromFrame =
  | { escale: 'ready' }
  | { escale: 'close' }
  | { escale: 'token'; id: string }
  | { escale: 'tool'; id: string; name: string; args: Record<string, unknown> };

export type FromPage =
  | {
      escale: 'open';
      /** True when the page can give a token for its customer. */
      signedIn: boolean;
      language: string | null;
      tools: string[];
    }
  | { escale: 'answer'; id: string; ok: boolean; value?: unknown };
