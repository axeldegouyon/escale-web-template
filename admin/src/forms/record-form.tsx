import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import {
  Button,
  Checkbox,
  CheckList,
  ErrorNote,
  Note,
  Select,
  TextArea,
  TextField,
} from '../../../shared/src/ui.tsx';
import { useChange } from '../session.tsx';
import { fromInput, toInput, type FieldKind } from './values.ts';

type Options = readonly { value: string; label: string; hint?: string }[];

/** One field of a form, tied to one name of the record. */
export type FormField = {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  /** Shows the field for some values of the others only. */
  when?: (values: Record<string, unknown>) => boolean;
} & (
  | { kind: Exclude<FieldKind, 'select' | 'checks' | 'checkbox'>; min?: number; max?: number }
  | { kind: 'checkbox' }
  | { kind: 'select' | 'checks'; options: Options }
);

interface RecordFormProps {
  fields: readonly FormField[];
  values: Record<string, unknown>;
  submit: string;
  /** Gets the changed fields only with `changesOnly`, and all of them otherwise. */
  onSave: (values: Record<string, unknown>) => Promise<unknown>;
  changesOnly?: boolean;
  /** Fields the environment of the server sets, with their variable: they show, and never change. */
  managed?: Readonly<Record<string, string>>;
  onCancel?: () => void;
  children?: ReactNode;
}

/** A form made from the list of its fields. */
export function RecordForm(props: RecordFormProps): ReactNode {
  const { fields, values: initial, submit, onSave, changesOnly, onCancel, children } = props;
  const { managed = {} } = props;
  const { t } = useI18n();
  const [inputs, setInputs] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      fields.map((field) => [field.name, toInput(field.kind, initial[field.name])]),
    ),
  );
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [saved, setSaved] = useState(false);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const save = useChange(onSave);
  const shown = fields.filter((field) => field.when?.(inputs) ?? true);

  const submitForm = async (): Promise<void> => {
    const values: Record<string, unknown> = {};
    const wrong: Record<string, string> = {};
    for (const { name, kind } of shown) {
      if (name in managed) continue;
      // A secret is written and never read: an empty field leaves it as it is
      if ((changesOnly || kind === 'secret') && !touched.has(name)) continue;
      try {
        values[name] = fromInput(kind, inputs[name]);
      } catch {
        wrong[name] = t('This is not valid JSON');
      }
    }
    setProblems(wrong);
    if (Object.keys(wrong).length > 0) return;
    if (await save.run(values)) {
      setSaved(true);
      setTouched(new Set());
    }
  };
  const change = (name: string, value: unknown): void => {
    setInputs((old) => ({ ...old, [name]: value }));
    setTouched((old) => new Set(old).add(name));
    setSaved(false);
  };
  return (
    <form
      className="stack record"
      onSubmit={(event) => {
        event.preventDefault();
        void submitForm();
      }}
    >
      {shown.map((field) => (
        <Input
          key={field.name}
          field={field}
          variable={managed[field.name]}
          value={inputs[field.name]}
          error={problems[field.name]}
          onValue={(value) => change(field.name, value)}
        />
      ))}
      {children}
      <ErrorNote error={save.error} />
      {saved && <Note kind="good">{t('Saved.')}</Note>}
      <div className="row">
        <Button
          kind="primary"
          type="submit"
          busy={save.busy}
          disabled={changesOnly === true && touched.size === 0}
        >
          {submit}
        </Button>
        {onCancel && <Button onClick={onCancel}>{t('Cancel')}</Button>}
      </div>
    </form>
  );
}

function Input(props: {
  field: FormField;
  /** Variable of the server that sets the field. */
  variable: string | undefined;
  value: unknown;
  error: string | undefined;
  onValue: (value: unknown) => void;
}): ReactNode {
  const { field, variable, value, error, onValue } = props;
  const { t } = useI18n();
  const { label, required } = field;
  const hint = variable ? t('Set by {variable} on the server', { variable }) : field.hint;
  const disabled = variable !== undefined;
  const common = { label, hint, error, required, disabled };
  switch (field.kind) {
    case 'checkbox':
      return (
        <Checkbox
          label={label}
          {...(hint ? { hint } : {})}
          checked={value === true}
          disabled={disabled}
          onValue={onValue}
        />
      );
    case 'select':
      return <Select {...common} value={String(value)} options={field.options} onValue={onValue} />;
    case 'checks':
      return (
        <CheckList
          legend={label}
          values={value as string[]}
          options={field.options}
          onValues={onValue}
        />
      );
    case 'long':
    case 'lines':
    case 'json':
      return (
        <TextArea
          {...common}
          code={field.kind === 'json'}
          rows={field.kind === 'json' ? 8 : 4}
          value={String(value)}
          onText={onValue}
        />
      );
    default:
      return (
        <TextField
          {...common}
          type={INPUT_TYPES[field.kind] ?? 'text'}
          {...(field.kind === 'money' ? { step: 'any' } : {})}
          min={field.min}
          max={field.max}
          autoComplete={field.kind === 'secret' ? 'new-password' : 'off'}
          value={String(value)}
          onText={onValue}
        />
      );
  }
}

const INPUT_TYPES: Partial<Record<FieldKind, string>> = {
  number: 'number',
  money: 'number',
  secret: 'password',
  email: 'email',
  url: 'url',
  color: 'color',
};
