import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import {
  Button,
  Checkbox,
  CheckList,
  Select,
  TextArea,
  TextField,
} from '../../../shared/src/ui.tsx';
import { conditionOf, simpleOf, type Condition, type Operator } from '../forms/condition.ts';

type Procedure = Schemas['Procedure'];
type Step = Procedure['steps'][number];
type Rule = Procedure['rules'][number];

/** Edits one procedure of an agent. */
export function ProcedureForm(props: {
  procedure: Procedure;
  tools: string[];
  onChange: (procedure: Procedure | null) => void;
}): ReactNode {
  const { procedure, tools, onChange } = props;
  const { t } = useI18n();
  const { steps, rules } = procedure;
  const set = (changes: Partial<Procedure>): void => onChange({ ...procedure, ...changes });
  return (
    <section className="panel">
      <details open={procedure.name === ''}>
        <summary>{procedure.name || t('New procedure')}</summary>
        <div className="stack">
          <TextField
            label={t('Name')}
            required
            maxLength={100}
            value={procedure.name}
            onText={(name) => set({ name })}
          />
          <TextField
            label={t('When it applies')}
            hint={t('Such as: the customer wants their money back')}
            required
            value={procedure.trigger}
            onText={(trigger) => set({ trigger })}
          />
          <Checkbox
            label={t('On')}
            checked={procedure.enabled}
            onValue={(enabled) => set({ enabled })}
          />
          <h3>{t('Steps')}</h3>
          {steps.map((step, index) => (
            <StepForm
              key={index}
              step={step}
              number={index + 1}
              tools={tools}
              onChange={(changed) =>
                set({ steps: changed ? steps.with(index, changed) : steps.toSpliced(index, 1) })
              }
            />
          ))}
          <Button
            onClick={() => set({ steps: [...steps, { title: '', instructions: '', tools: null }] })}
          >
            {t('Add a step')}
          </Button>
          <h3>{t('Rules')}</h3>
          <p className="muted small">
            {t('Escale checks them itself, whatever the agent decides.')}
          </p>
          {rules.map((rule, index) => (
            <RuleForm
              key={index}
              rule={rule}
              tools={tools}
              onChange={(changed) =>
                set({ rules: changed ? rules.with(index, changed) : rules.toSpliced(index, 1) })
              }
            />
          ))}
          <div className="row">
            <Button
              disabled={tools.length === 0}
              onClick={() =>
                set({
                  rules: [
                    ...rules,
                    {
                      tool: tools[0]!,
                      condition: {
                        op: 'eq',
                        left: { fact: 'customer.plan' },
                        right: { value: '' },
                      },
                      message: '',
                      onRefusal: 'explain',
                    },
                  ],
                })
              }
            >
              {t('Add a rule')}
            </Button>
            <Button kind="danger" onClick={() => onChange(null)}>
              {t('Remove the procedure')}
            </Button>
          </div>
        </div>
      </details>
    </section>
  );
}

function StepForm(props: {
  step: Step;
  number: number;
  tools: string[];
  onChange: (step: Step | null) => void;
}): ReactNode {
  const { step, number, tools, onChange } = props;
  const { t } = useI18n();
  return (
    <fieldset className="panel stack">
      <legend>{t('Step {n}', { n: number })}</legend>
      <TextField
        label={t('Title')}
        required
        value={step.title}
        onText={(title) => onChange({ ...step, title })}
      />
      <TextArea
        label={t('What to do')}
        required
        rows={2}
        value={step.instructions}
        onText={(instructions) => onChange({ ...step, instructions })}
      />
      <Checkbox
        label={t('Only some tools during this step')}
        checked={step.tools !== null}
        onValue={(limited) => onChange({ ...step, tools: limited ? [] : null })}
      />
      {step.tools && (
        <CheckList
          legend={t('Tools of the step')}
          values={step.tools}
          options={tools.map((name) => ({ value: name, label: name }))}
          onValues={(names) => onChange({ ...step, tools: names })}
        />
      )}
      <Button onClick={() => onChange(null)}>{t('Remove the step')}</Button>
    </fieldset>
  );
}

function RuleForm(props: {
  rule: Rule;
  tools: string[];
  onChange: (rule: Rule | null) => void;
}): ReactNode {
  const { rule, tools, onChange } = props;
  const { t } = useI18n();
  const names = tools.includes(rule.tool) ? tools : [rule.tool, ...tools];
  return (
    <fieldset className="panel stack">
      <legend>{t('Rule')}</legend>
      <Select
        label={t('Tool')}
        value={rule.tool}
        onValue={(tool) => onChange({ ...rule, tool })}
        options={names.map((name) => ({ value: name, label: name }))}
      />
      <ConditionForm
        condition={rule.condition}
        onChange={(condition) => onChange({ ...rule, condition })}
      />
      <TextField
        label={t('What the agent explains otherwise')}
        required
        value={rule.message}
        onText={(message) => onChange({ ...rule, message })}
      />
      <Select
        label={t('Then')}
        value={rule.onRefusal}
        onValue={(onRefusal) => onChange({ ...rule, onRefusal })}
        options={[
          { value: 'explain', label: t('The agent explains it') },
          { value: 'handover', label: t('A person takes over') },
        ]}
      />
      <Button onClick={() => onChange(null)}>{t('Remove the rule')}</Button>
    </fieldset>
  );
}

function ConditionForm(props: {
  condition: Condition;
  onChange: (condition: Condition) => void;
}): ReactNode {
  const { condition, onChange } = props;
  const { t } = useI18n();
  const simple = simpleOf(condition);
  const [text, setText] = useState(() => JSON.stringify(condition, null, 2));
  const [problem, setProblem] = useState<string | undefined>();
  if (!simple) {
    return (
      <TextArea
        label={t('It runs only if (JSON)')}
        code
        rows={8}
        value={text}
        error={problem}
        onText={(value) => {
          setText(value);
          try {
            onChange(JSON.parse(value) as Condition);
            setProblem(undefined);
          } catch {
            setProblem(t('This is not valid JSON'));
          }
        }}
      />
    );
  }
  const operators: Record<Operator, string> = {
    eq: t('is'),
    ne: t('is not'),
    lt: t('is less than'),
    lte: t('is at most'),
    gt: t('is more than'),
    gte: t('is at least'),
    in: t('is one of'),
    not_in: t('is none of'),
    contains: t('contains'),
    exists: t('is known'),
    within_days: t('was less than … days ago'),
    older_than_days: t('was more than … days ago'),
  };
  return (
    <div className="columns">
      <TextField
        label={t('It runs only if')}
        hint={t('A fact such as args.amount, customer.plan or results.get_order.delivered_at')}
        required
        value={simple.fact}
        onText={(fact) => onChange(conditionOf({ ...simple, fact }))}
      />
      <Select
        label={t('Comparison')}
        value={simple.op}
        onValue={(op) => onChange(conditionOf({ ...simple, op }))}
        options={(Object.keys(operators) as Operator[]).map((value) => ({
          value,
          label: operators[value],
        }))}
      />
      {simple.op !== 'exists' && (
        <TextField
          label={t('Value')}
          hint={t('A list is written ["a", "b"]')}
          value={simple.value}
          onText={(value) => onChange(conditionOf({ ...simple, value }))}
        />
      )}
    </div>
  );
}
