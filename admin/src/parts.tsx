import { useState, type ReactNode } from 'react';
import { useLoad } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { Await, Button, Dialog, ErrorNote } from '../../shared/src/ui.tsx';
import { differences } from './forms/values.ts';
import { useChange } from './session.tsx';

/** Links between the parts of a screen. */
export function Tabs(props: {
  label: string;
  current: string;
  tabs: readonly { path: string; label: string; key: string }[];
}): ReactNode {
  return (
    <nav className="tabs" aria-label={props.label}>
      {props.tabs.map(({ path, label, key }) => (
        <a key={key} href={`#${path}`} aria-current={key === props.current ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

/** Shows two versions of a record side by side, with only what differs. */
export function Diff(props: { before: unknown; after: unknown }): ReactNode {
  const { t } = useI18n();
  const changes = differences(props.before, props.after);
  if (changes.length === 0) return <p className="muted">{t('Nothing changes.')}</p>;
  return (
    <div className="table-scroll" tabIndex={0}>
      <table className="diff">
        <thead>
          <tr>
            <th>{t('Field')}</th>
            <th>{t('Before')}</th>
            <th>{t('After')}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map(({ path, before, after }) => (
            <tr key={path}>
              <th scope="row">{path}</th>
              <td>{before === '' ? '–' : <del>{before}</del>}</td>
              <td>{after === '' ? '–' : <ins>{after}</ins>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A list the server gives page after page. */
export function Pages<T>(props: {
  /** Reads the list again from its start when it changes. */
  filter: string;
  load: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor: string | null }>;
  empty: string;
  children: (items: T[], reload: () => void) => ReactNode;
}): ReactNode {
  return <PagesOf key={props.filter} {...props} />;
}

function PagesOf<T>(props: Parameters<typeof Pages<T>>[0]): ReactNode {
  const { load, empty, children } = props;
  const { t } = useI18n();
  const [more, setMore] = useState<{ items: T[]; nextCursor: string | null } | null>(null);
  const first = useLoad(() => load(undefined));
  const next = useChange(async (cursor: string) => {
    const page = await load(cursor);
    setMore({ items: [...(more?.items ?? []), ...page.items], nextCursor: page.nextCursor });
  });
  return (
    <Await state={first}>
      {(page) => {
        const items = [...page.items, ...(more?.items ?? [])];
        const { nextCursor } = more ?? page;
        const reload = (): void => {
          setMore(null);
          first.reload();
        };
        if (items.length === 0) return <p className="muted">{empty}</p>;
        return (
          <div className="stack">
            {children(items, reload)}
            <ErrorNote error={next.error} />
            {nextCursor && (
              <Button busy={next.busy} onClick={() => void next.run(nextCursor)}>
                {t('Show more')}
              </Button>
            )}
          </div>
        );
      }}
    </Await>
  );
}

/** A button that asks before it runs something that cannot be undone. */
export function DangerButton(props: {
  label: string;
  question: string;
  onRun: () => Promise<unknown>;
}): ReactNode {
  const { label, question, onRun } = props;
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const run = useChange(async () => {
    await onRun();
    setAsking(false);
  });
  return (
    <>
      <Button kind="danger" onClick={() => setAsking(true)}>
        {label}
      </Button>
      {asking && (
        <Dialog title={label} onClose={() => setAsking(false)}>
          <div className="stack">
            <p>{question}</p>
            <ErrorNote error={run.error} />
            <div className="row">
              <Button kind="danger" busy={run.busy} onClick={() => void run.run()}>
                {label}
              </Button>
              <Button onClick={() => setAsking(false)}>{t('Cancel')}</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Shows a secret that will never be shown again. */
export function SecretDialog(props: {
  title: string;
  secret: string;
  onClose: () => void;
}): ReactNode {
  const { title, secret, onClose } = props;
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="stack">
        <p>{t('Copy it now: it is shown once.')}</p>
        <pre tabIndex={0}>{secret}</pre>
        <div className="row">
          <Button
            kind="primary"
            onClick={() => void navigator.clipboard.writeText(secret).then(() => setCopied(true))}
          >
            {copied ? t('Copied') : t('Copy')}
          </Button>
          <Button onClick={onClose}>{t('I have kept it')}</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Names of the audiences and of the roles. */
export function useNames(): {
  audience: Record<'visitor' | 'customer' | 'admin', string>;
  role: Record<'admin' | 'support', string>;
  risk: Record<'read' | 'write' | 'destructive', string>;
} {
  const { t } = useI18n();
  return {
    audience: { visitor: t('Visitors'), customer: t('Customers'), admin: t('Team') },
    role: { admin: t('Administrator'), support: t('Support') },
    risk: { read: t('Reads'), write: t('Changes data'), destructive: t('Destructive') },
  };
}

/** The audiences, as options of a field. */
export function useAudiences(): { value: 'visitor' | 'customer' | 'admin'; label: string }[] {
  const { audience } = useNames();
  return (['visitor', 'customer', 'admin'] as const).map((value) => ({
    value,
    label: audience[value],
  }));
}
