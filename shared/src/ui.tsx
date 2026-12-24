import { EscaleError } from '@escale/sdk';
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { useI18n, type Translator } from './i18n.tsx';
import type { Loaded } from './hooks.ts';

const PATHS = {
  send: 'M4 12 20 4l-5 16-3-7z',
  attach: 'M8 12.5 14 6.5a3 3 0 0 1 4.2 4.2l-8 8a5 5 0 0 1-7-7l7.5-7.5',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17.5 19 7',
  chat: 'M4 5h16v11H9l-5 4z',
  ticket: 'M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3z',
  person: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.5-4 3-6 7-6s6.5 2 7 6',
  up: 'M7 11v8H4v-8zM7 11l4-7c1.5 0 2.5 1 2 3l-.5 3H19l-1.5 9H7',
  down: 'M17 13V5h3v8zM17 13l-4 7c-1.5 0-2.5-1-2-3l.5-3H5l1.5-9H17',
  menu: 'M4 7h16M4 12h16M4 17h16',
  refresh: 'M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5',
  inbox: 'M4 13h4l1.5 3h5L16 13h4M4 13 7 5h10l3 8v6H4z',
  shield: 'M12 4l7 2.5V12c0 4-3 7-7 8-4-1-7-4-7-8V6.5z',
  tool: 'M14 6a4 4 0 0 0-5 5l-5 5 3 3 5-5a4 4 0 0 0 5-5l-2.5 2.5-3-3z',
  book: 'M5 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5zM19 5h-4a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h4z',
  chart: 'M5 20V10M12 20V4M19 20v-7',
  settings: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  test: 'M9 4h6M10 4v6l-5 9h14l-5-9V4',
} as const;
export type IconName = keyof typeof PATHS;

/** Draws an icon. The text beside it, or the label of its button, gives its meaning. */
export function Icon({ name }: { name: IconName }): ReactNode {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: 'primary' | 'plain' | 'danger' | 'quiet';
  icon?: IconName;
  busy?: boolean;
};

export function Button(props: ButtonProps): ReactNode {
  const { kind = 'plain', icon, busy = false, children, className = '', disabled, ...rest } = props;
  return (
    <button
      type="button"
      className={`button ${kind} ${className}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
}

/** Ties a control to its label, its help and its error. */
function Field(
  props: FieldProps & {
    children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
  },
): ReactNode {
  const { label, hint, error, children } = props;
  const id = useId();
  const describedBy = hint || error ? `${id}-help` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy })}
      {describedBy && (
        <p id={describedBy} className={error ? 'field-error' : 'field-hint'}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function TextField(
  props: FieldProps & InputHTMLAttributes<HTMLInputElement> & { onText?: (text: string) => void },
): ReactNode {
  const { label, hint, error, onText, ...input } = props;
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onText?.(event.target.value)}
          {...input}
        />
      )}
    </Field>
  );
}

export function TextArea(
  props: FieldProps &
    TextareaHTMLAttributes<HTMLTextAreaElement> & {
      onText?: (text: string) => void;
      code?: boolean;
    },
): ReactNode {
  const { label, hint, error, onText, code, ...input } = props;
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <textarea
          id={id}
          rows={4}
          className={code ? 'code' : undefined}
          spellCheck={code ? false : undefined}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onText?.(event.target.value)}
          {...input}
        />
      )}
    </Field>
  );
}

export function Select<T extends string>(
  props: FieldProps &
    Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value'> & {
      value: T;
      options: readonly { value: T; label: string }[];
      onValue: (value: T) => void;
    },
): ReactNode {
  const { label, hint, error, options, onValue, ...select } = props;
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          onChange={(event) => onValue(event.target.value as T)}
          {...select}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Checkbox(props: {
  label: string;
  checked: boolean;
  onValue: (checked: boolean) => void;
  disabled?: boolean;
  hint?: string;
}): ReactNode {
  const { label, checked, onValue, disabled, hint } = props;
  return (
    <label className="checkbox">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onValue(event.target.checked)}
      />
      <span>
        {label}
        {hint && <span className="field-hint">{hint}</span>}
      </span>
    </label>
  );
}

/** Chooses several values among a few. */
export function CheckList<T extends string>(props: {
  legend: string;
  values: readonly T[];
  options: readonly { value: T; label: string; hint?: string }[];
  onValues: (values: T[]) => void;
}): ReactNode {
  const { legend, values, options, onValues } = props;
  return (
    <fieldset className="checklist">
      <legend>{legend}</legend>
      <div>
        {options.map(({ value, label, hint }) => (
          <Checkbox
            key={value}
            label={label}
            {...(hint ? { hint } : {})}
            checked={values.includes(value)}
            onValue={(checked) =>
              onValues(checked ? [...values, value] : values.filter((item) => item !== value))
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Says what went wrong, in the words of the person rather than of the network. */
export function errorText(error: unknown, { t }: Translator): string {
  if (!(error instanceof EscaleError)) return t('Something went wrong. Try again.');
  switch (error.code) {
    case 'network':
      return t('The server cannot be reached. Check your connection.');
    case 'rate_limited':
      return t('That was a lot at once. Wait a moment, then try again.');
    case 'unauthenticated':
      return error.status === 401 && error.message ? error.message : t('Sign in again.');
    case 'unexpected':
      return `${t('Something went wrong. Try again.')} ${error.requestId ?? ''}`.trim();
    default: {
      const fields = Object.entries(error.fields).map(([name, problem]) => `${name}: ${problem}`);
      return [error.message, ...fields].join('\n');
    }
  }
}

export function ErrorNote({ error }: { error: unknown }): ReactNode {
  const i18n = useI18n();
  if (!error) return null;
  return (
    <p className="note error" role="alert">
      {errorText(error, i18n)}
    </p>
  );
}

export function Note(props: {
  kind?: 'info' | 'warning' | 'good';
  children: ReactNode;
}): ReactNode {
  return <div className={`note ${props.kind ?? 'info'}`}>{props.children}</div>;
}

export function Badge(props: {
  kind?: 'neutral' | 'good' | 'warning' | 'bad' | 'accent';
  children: ReactNode;
}): ReactNode {
  return <span className={`badge ${props.kind ?? 'neutral'}`}>{props.children}</span>;
}

/** Shows the data once it is there, and what to do when it is not. */
export function Await<T>(props: { state: Loaded<T>; children: (data: T) => ReactNode }): ReactNode {
  const { state, children } = props;
  const { t } = useI18n();
  if (state.data !== null) {
    return (
      <>
        <ErrorNote error={state.error} />
        {children(state.data)}
      </>
    );
  }
  if (state.error) {
    return (
      <div className="stack">
        <ErrorNote error={state.error} />
        <Button icon="refresh" onClick={state.reload}>
          {t('Try again')}
        </Button>
      </div>
    );
  }
  return (
    <p className="loading" role="status">
      {t('Loading…')}
    </p>
  );
}

/** A window above the page. The browser keeps the focus in it, and closes it with Escape. */
export function Dialog(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}): ReactNode {
  const { title, onClose, children, wide } = props;
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog wide' : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <Button kind="quiet" icon="close" aria-label={t('Close')} onClick={onClose} />
      </header>
      {children}
    </dialog>
  );
}
