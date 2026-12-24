import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Await, Button, Dialog } from '../../../shared/src/ui.tsx';
import { RecordForm } from '../forms/record-form.tsx';
import type { ScreenProps } from '../layout.tsx';
import { DangerButton, useAudiences, useNames } from '../parts.tsx';
import { useSession } from '../session.tsx';

type Simulation = Schemas['Simulation'];
type Case = Schemas['SimulationInput'];

/** The cases that run before a version of an agent is published. */
export default function Simulations(_props: ScreenProps): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const { audience } = useNames();
  const cases = useLoad(() => client.call('listSimulations'));
  const [editing, setEditing] = useState<Simulation | 'new' | null>(null);
  const done = (): void => {
    setEditing(null);
    cases.reload();
  };
  return (
    <div className="stack">
      <div className="row">
        <h1 className="grow">{t('Simulations')}</h1>
        <Button kind="primary" onClick={() => setEditing('new')}>
          {t('New case')}
        </Button>
      </div>
      <p className="muted">
        {t('Conversations to replay on each new version, with what must happen in them.')}
      </p>
      <Await state={cases}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="muted">{t('Nothing here.')}</p>
          ) : (
            <ul className="thread">
              {items.map((item) => (
                <li key={item.id} className="panel row">
                  <strong className="grow">{item.case.name}</strong>
                  <span className="muted">{audience[item.case.audience]}</span>
                  <Button onClick={() => setEditing(item)}>{t('Edit')}</Button>
                  <DangerButton
                    label={t('Delete')}
                    question={t('Its results are deleted too.')}
                    onRun={async () => {
                      await client.call('deleteSimulation', { path: { id: item.id } });
                      done();
                    }}
                  />
                </li>
              ))}
            </ul>
          )
        }
      </Await>
      {editing && (
        <Dialog
          title={editing === 'new' ? t('New case') : editing.case.name}
          onClose={() => setEditing(null)}
          wide
        >
          <CaseForm
            value={editing === 'new' ? null : editing.case}
            onSave={async (body) => {
              if (editing === 'new') await client.call('createSimulation', { body });
              else await client.call('updateSimulation', { path: { id: editing.id }, body });
              done();
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

const LISTS = ['calls', 'forbiddenCalls', 'refusedCalls', 'contains', 'excludes'] as const;

function CaseForm(props: {
  value: Case | null;
  onSave: (value: Case) => Promise<unknown>;
}): ReactNode {
  const { value, onSave } = props;
  const { t } = useI18n();
  const audiences = useAudiences();
  const isScript = (values: Record<string, unknown>): boolean => values['mode'] === 'transcript';
  return (
    <RecordForm
      values={{
        ...{ audience: 'customer', recordedResults: {}, outcome: '' },
        ...value,
        ...value?.expectations,
        mode: value?.persona ? 'persona' : 'transcript',
        personaDescription: value?.persona?.description,
        personaGoal: value?.persona?.goal,
        externalId: value?.customer?.externalId,
        attributes: value?.customer?.attributes ?? null,
      }}
      submit={t('Save')}
      onSave={(values) => onSave(caseOf(values))}
      fields={[
        { name: 'name', kind: 'text', label: t('Name'), required: true },
        { name: 'audience', kind: 'select', label: t('Agent of'), options: audiences },
        {
          ...{ name: 'mode', kind: 'select', label: t('The person') },
          options: [
            { value: 'transcript', label: t('Says fixed sentences') },
            { value: 'persona', label: t('Is played by a model') },
          ],
        },
        {
          ...{ name: 'transcript', kind: 'lines', label: t('What they say') },
          ...{ hint: t('One message per line'), required: true, when: isScript },
        },
        {
          ...{ name: 'personaDescription', kind: 'long', label: t('Who they are') },
          ...{ required: true, when: (values) => !isScript(values) },
        },
        {
          ...{ name: 'personaGoal', kind: 'text', label: t('What they want') },
          ...{ required: true, when: (values) => !isScript(values) },
        },
        {
          ...{ name: 'externalId', kind: 'text', label: t('ID of the customer in your app') },
          when: (values) => values['audience'] === 'customer',
        },
        {
          ...{ name: 'attributes', kind: 'json', label: t('Attributes of the customer') },
          when: (values) => values['audience'] === 'customer',
        },
        {
          ...{ name: 'recordedResults', kind: 'json', label: t('Recorded answers of the tools') },
          hint: t('By name of the tool. Your app is never called.'),
        },
        { name: 'calls', kind: 'lines', label: t('Tools that must be called') },
        { name: 'forbiddenCalls', kind: 'lines', label: t('Tools that must not be called') },
        { name: 'refusedCalls', kind: 'lines', label: t('Tools that Escale must refuse') },
        { name: 'contains', kind: 'lines', label: t('Words the answers must contain') },
        { name: 'excludes', kind: 'lines', label: t('Words the answers must not contain') },
        {
          ...{ name: 'outcome', kind: 'select', label: t('How it ends') },
          options: [
            { value: '', label: t('Any') },
            { value: 'resolved', label: t('Solved') },
            { value: 'handed_over', label: t('With a person') },
            { value: 'open', label: t('Not over') },
          ],
        },
      ]}
    />
  );
}

/** Builds a case from the fields of the form. */
function caseOf(values: Record<string, unknown>): Case {
  const text = (name: string): string => String(values[name] ?? '');
  const expectations = Object.fromEntries(
    LISTS.map((name) => [name, values[name] as string[]]).filter(([, list]) => list!.length > 0),
  ) as Case['expectations'];
  const isScript = values['mode'] === 'transcript';
  const { externalId, attributes } = values as { externalId?: string; attributes?: object };
  return {
    audience: values['audience'] as Case['audience'],
    name: text('name'),
    transcript: isScript ? (values['transcript'] as string[]) : null,
    persona: isScript
      ? null
      : { description: text('personaDescription'), goal: text('personaGoal') },
    recordedResults: (values['recordedResults'] as Case['recordedResults'] | null) ?? {},
    customer: externalId
      ? { externalId, ...(attributes ? { attributes: attributes as Record<string, string> } : {}) }
      : null,
    expectations: {
      ...expectations,
      ...(values['outcome'] ? { outcome: values['outcome'] as 'open' } : {}),
    },
  };
}
