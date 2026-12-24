import type { FromFrame, FromPage } from './protocol.ts';

/** What the page of the host app sets as `window.EscaleWidget` before the script runs. */
export interface WidgetSettings {
  /** Gives a token of the host app for its signed-in customer. Leave it out for a visitor. */
  hostToken?: (() => Promise<string>) | false | '' | null;
  /** Functions the agent may call in the page, by the name of their tool. */
  tools?: Record<string, (args: Record<string, unknown>) => unknown>;
  language?: string;
  /** Text of the button. */
  label?: string;
  /** Colours of the button, such as the ones of your brand. */
  color?: string;
  textColor?: string;
  open?: () => void;
  close?: () => void;
}

// A function, so that the script leaves nothing but `EscaleWidget` in the page
(() => {
  const script = document.currentScript as HTMLScriptElement | null;
  const page = window as Window & { EscaleWidget?: WidgetSettings };
  const settings = (page.EscaleWidget ??= {});
  if (!script || settings.open) return;
  const source = new URL(script.src);
  const { origin } = source;
  const language = settings.language ?? document.documentElement.lang;
  const label = settings.label ?? (language.startsWith('fr') ? 'Aide' : 'Help');
  const Z_INDEX = '2147483000';

  const host = document.createElement('div');
  // The styles of the page stay out. The root is open so that tools can check its accessibility
  const root = host.attachShadow({ mode: 'open' });
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  Object.assign(button.style, {
    position: 'fixed',
    insetInlineEnd: '20px',
    bottom: '20px',
    zIndex: Z_INDEX,
    minHeight: '48px',
    padding: '0 22px',
    border: '2px solid #fff',
    borderRadius: '24px',
    background: settings.color ?? '#0b5d57',
    color: settings.textColor ?? '#fff',
    font: '600 16px/1 system-ui, sans-serif',
    cursor: 'pointer',
    boxShadow: '0 4px 14px rgb(0 0 0 / 25%)',
  });
  root.append(button);
  let frame: HTMLIFrameElement | null = null;

  const post = (message: FromPage): void => frame?.contentWindow?.postMessage(message, origin);

  /** Runs something of the page for the frame, and sends its result or its failure. */
  const answer = async (id: string, work: () => unknown): Promise<void> => {
    try {
      post({ escale: 'answer', id, ok: true, value: await work() });
    } catch {
      post({ escale: 'answer', id, ok: false });
    }
  };

  const createFrame = (): HTMLIFrameElement => {
    const element = document.createElement('iframe');
    element.title = label;
    element.src = `${origin}${source.pathname.replace(/loader\.js$/, '')}`;
    element.allow = 'clipboard-write';
    Object.assign(element.style, {
      position: 'fixed',
      insetInlineEnd: '0',
      bottom: '0',
      zIndex: Z_INDEX,
      width: 'min(420px, 100vw)',
      height: 'min(680px, 100dvh)',
      border: '0',
      borderRadius: '12px 12px 0 0',
      boxShadow: '0 8px 40px rgb(0 0 0 / 30%)',
      background: 'Canvas',
    });
    return element;
  };

  const toggle = (open: boolean): void => {
    if (open && !frame) {
      frame = createFrame();
      root.append(frame);
    }
    if (frame) frame.hidden = !open;
    if (frame) frame.style.display = open ? 'block' : 'none';
    button.style.display = open ? 'none' : 'block';
    button.setAttribute('aria-expanded', String(open));
    if (open) frame?.focus();
    else button.focus();
  };

  addEventListener('message', (event: MessageEvent<FromFrame>) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    const { data } = event;
    switch (data?.escale) {
      case 'ready':
        post({
          escale: 'open',
          signedIn: Boolean(settings.hostToken),
          language: language || null,
          tools: Object.keys(settings.tools ?? {}),
        });
        break;
      case 'close':
        toggle(false);
        break;
      case 'token':
        void answer(data.id, () => settings.hostToken && settings.hostToken());
        break;
      case 'tool': {
        const { name, args } = data;
        const tools = settings.tools ?? {};
        void answer(data.id, () => {
          if (!Object.hasOwn(tools, name)) throw new Error('unknown tool');
          return tools[name]!(args);
        });
        break;
      }
    }
  });
  button.addEventListener('click', () => toggle(true));
  settings.open = () => toggle(true);
  settings.close = () => toggle(false);
  const mount = (): void => document.body.append(host);
  if (document.body) mount();
  else addEventListener('DOMContentLoaded', mount);
})();
