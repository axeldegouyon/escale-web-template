import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import {
  Button,
  Checkbox,
  CheckList,
  ErrorNote,
  TextArea,
  TextField,
} from '../../../shared/src/ui.tsx';
import { useChange } from '../session.tsx';
import type { AgentContext } from './agents.tsx';
import { ProcedureForm } from './procedure-form.tsx';

type Config = Schemas['AgentInput'];
type Procedure = Schemas['Procedure'];

const EMPTY_PROCEDURE: Procedure = {
  name: '',
  trigger: '',
  enabled: true,
  steps: [{ title: '', instructions: '', tools: null }],
  rules: [],
};

/** Edits a version of an agent. Saving makes a new version, which nobody uses before it is published. */
export function AgentForm(props: {
  audience: Schemas['Audience'];
  config: Config;
  context: AgentContext;
  onSave: (config: Config) => Promise<unknown>;
  onCancel: () => void;
}): ReactNode {
  const { audience, context, onSave, onCancel } = props;
  const { t, pick } = useI18n();
  const [config, setConfig] = useState(props.config);
  const save = useChange(() => onSave(config));
  const set = (changes: Partial<Config>): void => setConfig((old) => ({ ...old, ...changes }));
  const { handoverRules } = config;
  const keywords = handoverRules.flatMap((rule) => (rule.kind === 'keyword' ? [rule.value] : []));
  const handoverCategories = handoverRules.flatMap((rule) =>
    rule.kind === 'category' ? [rule.value] : [],
  );
  const afterNegative = handoverRules.some((rule) => rule.kind === 'negative_feedback');
  const setRules = (words: string[], categories: string[], negative: boolean): void =>
    set({
      handoverRules: [
        ...words.map((value) => ({ kind: 'keyword' as const, value })),
        ...categories.map((value) => ({ kind: 'category' as const, value })),
        ...(negative ? [{ kind: 'negative_feedback' as const }] : []),
      ],
    });
  const tools = context.tools.filter(({ published }) => published?.audiences.includes(audience));
  const categories = context.categories
    .filter((category) => category.active)
    .map(({ key, labels, sensitive }) => ({
      value: key,
      label: pick(labels, key),
      sensitive,
    }));
  const toolNames = tools.filter(({ id }) => config.toolIds.includes(id)).map(({ name }) => name);
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void save.run();
      }}
    >
      <section className="panel stack">
        <TextField
          label={t('Name shown in the chat')}
          required
          maxLength={100}
          value={config.name}
          onText={(name) => set({ name })}
        />
        <TextArea
          label={t('Instructions')}
          hint={t('Its tone and what it takes care of. The security rules of Escale come on top.')}
          required
          rows={12}
          value={config.systemPrompt}
          onText={(systemPrompt) => set({ systemPrompt })}
        />
        <div className="columns">
          <TextField
            label={t('Most steps for one answer')}
            type="number"
            min={1}
            max={50}
            required
            value={config.maxSteps}
            onText={(text) => set({ maxSteps: Number(text) })}
          />
          <TextField
            label={t('Most tokens for one answer')}
            type="number"
            min={256}
            required
            value={config.maxTokensPerTurn}
            onText={(text) => set({ maxTokensPerTurn: Number(text) })}
          />
        </div>
      </section>
      <section className="panel stack">
        <CheckList
          legend={t('Tools')}
          values={config.toolIds}
          onValues={(toolIds) => set({ toolIds })}
          options={tools.map(({ id, name, published }) => ({
            value: id,
            label: name,
            hint: published?.title ?? '',
          }))}
        />
        <CheckList
          legend={t('Knowledge')}
          values={config.collectionIds}
          onValues={(collectionIds) => set({ collectionIds })}
          options={context.collections.map(({ id, name }) => ({ value: id, label: name }))}
        />
      </section>
      {audience === 'customer' && (
        <section className="panel stack">
          <h2>{t('When a person takes over')}</h2>
          <TextArea
            label={t('Words that call a person')}
            hint={t('One per line')}
            defaultValue={keywords.join('\n')}
            onText={(text) =>
              setRules(
                text
                  .split('\n')
                  .map((word) => word.trim())
                  .filter(Boolean),
                handoverCategories,
                afterNegative,
              )
            }
          />
          <CheckList
            legend={t('Categories that always go to a person')}
            values={handoverCategories}
            onValues={(values) => setRules(keywords, values, afterNegative)}
            options={categories}
          />
          <Checkbox
            label={t('After two unhappy messages in a row')}
            checked={afterNegative}
            onValue={(value) => setRules(keywords, handoverCategories, value)}
          />
          <CheckList
            legend={t('Tickets the agent answers alone')}
            values={config.autonomousTicketCategories}
            onValues={(autonomousTicketCategories) => set({ autonomousTicketCategories })}
            options={categories.filter((category) => !category.sensitive)}
          />
        </section>
      )}
      <section className="stack">
        <h2>{t('Procedures')}</h2>
        <p className="muted">
          {t('The steps to follow for one kind of request, and rules the agent cannot bend.')}
        </p>
        {config.procedures.map((procedure, index) => (
          <ProcedureForm
            key={index}
            procedure={procedure}
            tools={toolNames}
            onChange={(changed) =>
              set({
                procedures: changed
                  ? config.procedures.with(index, changed)
                  : config.procedures.toSpliced(index, 1),
              })
            }
          />
        ))}
        <Button onClick={() => set({ procedures: [...config.procedures, EMPTY_PROCEDURE] })}>
          {t('Add a procedure')}
        </Button>
      </section>
      <ErrorNote error={save.error} />
      <div className="row">
        <Button kind="primary" type="submit" busy={save.busy}>
          {t('Save as a draft')}
        </Button>
        <Button onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}
