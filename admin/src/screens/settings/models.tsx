import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import {
  Await,
  Badge,
  Button,
  Checkbox,
  Dialog,
  ErrorNote,
  Note,
  TextField,
} from '../../../../shared/src/ui.tsx';
import { RecordForm, type FormField } from '../../forms/record-form.tsx';
import { DangerButton } from '../../parts.tsx';
import { useChange, useSession } from '../../session.tsx';

type Provider = Schemas['LlmProvider'];
type TaskModel = Schemas['TaskModel'];
type Task = Schemas['LlmTask'];
const TASKS: readonly Task[] = ['agent', 'guard', 'summary', 'embedding', 'simulation'];

/** The providers of models, and the model of each task. */
export function Models(): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const providers = useLoad(() => client.call('listLlmProviders'));
  const models = useLoad(() => client.call('listTaskModels'));
  const [editing, setEditing] = useState<Provider | 'new' | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const names: Record<Task, { label: string; hint: string }> = {
    agent: { label: t('Agents'), hint: t('Answers and uses the tools: choose a strong model') },
    guard: {
      label: t('Guard'),
      hint: t('Sorts each message and checks each answer: choose a small and fast model'),
    },
    summary: { label: t('Summaries'), hint: t('Sums up conversations and drafts articles') },
    embedding: { label: t('Search by meaning'), hint: t('A model for embeddings') },
    simulation: { label: t('Simulations'), hint: t('Plays the person in the tests') },
  };
  return (
    <Await state={providers}>
      {({ items }) => (
        <>
          <section className="panel stack">
            <div className="row">
              <h2 className="grow">{t('Providers')}</h2>
              <Button onClick={() => setEditing('new')}>{t('Add a provider')}</Button>
            </div>
            {items.length === 0 && (
              <Note>{t('The agents need one. Any API like the one of OpenAI works too.')}</Note>
            )}
            <ul className="thread">
              {items.map((provider) => (
                <ProviderRow
                  key={provider.id}
                  provider={provider}
                  onEdit={() => setEditing(provider)}
                  onChange={providers.reload}
                />
              ))}
            </ul>
          </section>
          <section className="panel stack">
            <h2>{t('Model of each task')}</h2>
            <Await state={models}>
              {({ items: chosen }) => (
                <ul className="thread">
                  {TASKS.map((name) => {
                    const model = chosen.find((item) => item.task === name);
                    const provider = items.find(({ id }) => id === model?.providerId);
                    return (
                      <li key={name} className="row">
                        <span className="grow">
                          <strong>{names[name].label}</strong>
                          <br />
                          <span className="muted small">{names[name].hint}</span>
                        </span>
                        <span>{model ? `${provider?.name ?? '?'} · ${model.model}` : '–'}</span>
                        <Button
                          disabled={items.length === 0}
                          onClick={() => setTask(name)}
                          aria-label={`${t('Choose')}: ${names[name].label}`}
                        >
                          {t('Choose')}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Await>
          </section>
          {editing && (
            <Dialog
              title={editing === 'new' ? t('Add a provider') : editing.name}
              onClose={() => setEditing(null)}
            >
              <ProviderForm
                provider={editing === 'new' ? null : editing}
                onSaved={() => {
                  setEditing(null);
                  providers.reload();
                }}
              />
            </Dialog>
          )}
          {task && (
            <Dialog title={names[task].label} onClose={() => setTask(null)}>
              <TaskForm
                task={task}
                providers={items}
                value={models.data?.items.find((item) => item.task === task) ?? null}
                onSaved={() => {
                  setTask(null);
                  models.reload();
                }}
              />
            </Dialog>
          )}
        </>
      )}
    </Await>
  );
}

function ProviderRow(props: {
  provider: Provider;
  onEdit: () => void;
  onChange: () => void;
}): ReactNode {
  const { provider, onEdit, onChange } = props;
  const { client } = useSession();
  const { t, date } = useI18n();
  const [model, setModel] = useState('');
  const [embeddings, setEmbeddings] = useState(false);
  const path = { id: provider.id };
  const test = useChange(async () => {
    await client.call('testLlmModel', { path, body: { model: model.trim(), embeddings } });
    onChange();
  });
  const abilities: Record<keyof Schemas['LlmCapabilities'], string> = {
    chat: t('chat'),
    streaming: t('streaming'),
    tools: t('tools'),
    parallelTools: t('several tools at once'),
    structured: t('structured answers'),
    embeddings: t('embeddings'),
  };
  return (
    <li className="panel stack">
      <div className="row">
        <strong className="grow">{provider.name}</strong>
        <span className="muted">{provider.baseUrl}</span>
        <Button onClick={onEdit}>{t('Edit')}</Button>
        <DangerButton
          label={t('Delete')}
          question={t('The tasks that use it lose their model.')}
          onRun={async () => {
            await client.call('deleteLlmProvider', { path });
            onChange();
          }}
        />
      </div>
      {!provider.dpaUrl && (
        <p className="muted small">
          {t('No link to a data processing agreement: make sure that you have one.')}
        </p>
      )}
      <form
        className="row end"
        onSubmit={(event) => {
          event.preventDefault();
          void test.run();
        }}
      >
        <div className="grow">
          <TextField label={t('Model to test')} required value={model} onText={setModel} />
        </div>
        <Checkbox label={t('For embeddings')} checked={embeddings} onValue={setEmbeddings} />
        <Button type="submit" icon="test" busy={test.busy}>
          {t('Test it')}
        </Button>
      </form>
      <ErrorNote error={test.error} />
      {Object.entries(provider.capabilities ?? {}).map(([name, able]) => (
        <p key={name} className="small">
          {name}{' '}
          {(Object.keys(abilities) as (keyof typeof abilities)[])
            .filter((ability) => able[ability])
            .map((ability) => (
              <Badge key={ability} kind="good">
                {abilities[ability]}
              </Badge>
            ))}
        </p>
      ))}
      {provider.testedAt && (
        <p className="muted small">{t('Tested on {date}', { date: date(provider.testedAt) })}</p>
      )}
    </li>
  );
}

function ProviderForm(props: { provider: Provider | null; onSaved: () => void }): ReactNode {
  const { provider, onSaved } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const fields: FormField[] = [
    { name: 'name', kind: 'text', label: t('Name'), required: true },
    ...(provider
      ? []
      : ([
          {
            ...{ name: 'kind', kind: 'select', label: t('API') },
            options: [
              { value: 'openai', label: t('OpenAI, or one that works like it') },
              { value: 'anthropic', label: 'Anthropic' },
            ],
          },
        ] satisfies FormField[])),
    {
      ...{ name: 'baseUrl', kind: 'url', label: t('Address'), required: true },
      hint: t('Such as {openai} or {anthropic}', {
        openai: 'https://api.openai.com/v1',
        anthropic: 'https://api.anthropic.com',
      }),
    },
    {
      ...{ name: 'apiStyle', kind: 'select', label: t('Kind of requests') },
      when: (values) => (provider?.kind ?? values['kind']) === 'openai',
      options: [
        { value: 'responses', label: t('Responses, for OpenAI') },
        { value: 'chat_completions', label: t('Chat completions, for most others') },
      ],
    },
    {
      ...{ name: 'apiKey', kind: 'secret', label: t('API key') },
      hint: provider?.hasApiKey ? t('One is stored. Leave it empty to keep it.') : undefined,
    },
    { name: 'dpaUrl', kind: 'url', label: t('Link to the data processing agreement') },
  ];
  return (
    <RecordForm
      fields={fields}
      values={provider ?? { kind: 'openai', apiStyle: 'responses' }}
      changesOnly={provider !== null}
      submit={t('Save')}
      onSave={async (values) => {
        if (provider) {
          await client.call('updateLlmProvider', { path: { id: provider.id }, body: values });
        } else {
          await client.call('createLlmProvider', { body: values as Schemas['LlmProviderInput'] });
        }
        onSaved();
      }}
    />
  );
}

function TaskForm(props: {
  task: Task;
  providers: Provider[];
  value: TaskModel | null;
  onSaved: () => void;
}): ReactNode {
  const { task, providers, value, onSaved } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const options = providers.map(({ id, name }) => ({ value: id, label: name }));
  const price = t('For a million tokens');
  const hasFallback = (values: Record<string, unknown>): boolean =>
    Boolean(values['fallbackProviderId']);
  return (
    <div className="stack">
      <RecordForm
        values={value ?? { providerId: providers[0]?.id }}
        submit={t('Save')}
        onSave={async (values) => {
          const fallbackProviderId = values['fallbackProviderId'] ?? null;
          await client.call('setTaskModel', {
            path: { task },
            body: { ...values, fallbackProviderId } as Schemas['TaskModelInput'],
          });
          onSaved();
        }}
        fields={[
          { name: 'providerId', kind: 'select', label: t('Provider'), options },
          { name: 'model', kind: 'text', label: t('Model'), required: true },
          { name: 'inputPriceMicros', kind: 'money', label: t('Price to read'), hint: price },
          { name: 'outputPriceMicros', kind: 'money', label: t('Price to write'), hint: price },
          ...(task === 'embedding'
            ? []
            : ([
                {
                  ...{ name: 'fallbackProviderId', kind: 'select' },
                  label: t('Provider when it fails'),
                  options: [{ value: '', label: t('None') }, ...options],
                },
                {
                  ...{ name: 'fallbackModel', kind: 'text', label: t('Model when it fails') },
                  ...{ required: true, when: hasFallback },
                },
                {
                  ...{ name: 'fallbackInputPriceMicros', kind: 'money', when: hasFallback },
                  ...{ label: t('Price to read, when it fails'), hint: price },
                },
                {
                  ...{ name: 'fallbackOutputPriceMicros', kind: 'money', when: hasFallback },
                  ...{ label: t('Price to write, when it fails'), hint: price },
                },
              ] satisfies FormField[])),
        ]}
      />
      {value && (
        <DangerButton
          label={t('Remove the model')}
          question={t('The task stops until you choose another one.')}
          onRun={async () => {
            await client.call('removeTaskModel', { path: { task } });
            onSaved();
          }}
        />
      )}
    </div>
  );
}
