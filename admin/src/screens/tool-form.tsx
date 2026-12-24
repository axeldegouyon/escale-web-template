import type { Schemas } from '@escale/sdk';
import type { ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { RecordForm, type FormField } from '../forms/record-form.tsx';
import { useAudiences, useNames } from '../parts.tsx';
import { useSession } from '../session.tsx';

type Spec = Schemas['ToolSpec'];
type Draft = Schemas['ToolDraft'];
type Claim = Schemas['Claim'];

/** Starts a tool with the safest choices. */
export function newSpec(): Spec {
  return {
    title: '',
    description: '',
    audiences: ['customer'],
    roles: ['admin'],
    risk: 'read',
    confirmation: 'none',
    confirmationTemplate: null,
    inputSchema: {
      type: 'object',
      properties: { order_id: { type: 'string', description: 'Number of the order' } },
      required: ['order_id'],
      additionalProperties: false,
    },
    outputSchema: null,
    bindings: [],
    ownership: null,
    outputFields: [],
    redactedFields: [],
    rateLimitPerMinute: 30,
    requestMapping: { method: 'GET', path: '/orders/{order_id}' },
    databaseOperation: null,
    dataResourceId: null,
    sqlText: null,
  };
}

/** Reads `parameter = claim` lines. */
function bindingsOf(lines: unknown): Spec['bindings'] {
  return (lines as string[]).map((line) => {
    const [parameter = '', claim = ''] = line.split('=').map((part) => part.trim());
    return { parameter, claim: claim as Claim };
  });
}

/** Edits the definition of a tool. The server checks it against the security floors. */
export function ToolForm(props: {
  draft: Draft;
  isNew?: boolean;
  onSave: (draft: Draft) => Promise<unknown>;
  onCancel?: () => void;
}): ReactNode {
  const { draft, isNew, onSave, onCancel } = props;
  const { spec } = draft;
  const { client } = useSession();
  const { t } = useI18n();
  const audiences = useAudiences();
  const names = useNames();
  const connectors = useLoad(() => client.call('listConnectors'));
  const isHttp = (values: Record<string, unknown>): boolean => values['kind'] === 'http';
  const isDatabase = (values: Record<string, unknown>): boolean => values['kind'] === 'database';
  if (!connectors.data) return <p className="loading">{t('Loading…')}</p>;
  const isGenerated =
    spec.databaseOperation !== null && spec.databaseOperation.operation !== 'query';
  const fields: FormField[] = [
    ...(isNew
      ? ([
          {
            ...{ name: 'name', kind: 'text', label: t('Name for the model'), required: true },
            hint: t('Small letters, digits and underscores, such as get_order'),
          },
          {
            ...{ name: 'kind', kind: 'select', label: t('Kind') },
            options: [
              { value: 'http', label: t('Request to your API') },
              { value: 'database', label: t('SQL query you wrote') },
              { value: 'client', label: t('Function of your page') },
            ],
          },
        ] satisfies FormField[])
      : []),
    {
      ...{ name: 'connectorId', kind: 'select', label: t('Connection') },
      when: (values) => values['kind'] !== 'client',
      options: [
        { value: '', label: t('Choose…') },
        ...connectors.data.items.map(({ id, name }) => ({ value: id, label: name })),
      ],
    },
    {
      ...{ name: 'title', kind: 'text', label: t('Title for the person'), required: true },
      hint: t('Shown while it runs, such as "Looking up your order"'),
    },
    { name: 'description', kind: 'long', label: t('Description for the model'), required: true },
    { name: 'audiences', kind: 'checks', label: t('Used by'), options: audiences },
    {
      ...{ name: 'roles', kind: 'checks', label: t('Roles in the team') },
      options: (['admin', 'support'] as const).map((value) => ({
        value,
        label: names.role[value],
      })),
    },
    {
      ...{ name: 'risk', kind: 'select', label: t('Risk') },
      options: (['read', 'write', 'destructive'] as const).map((value) => ({
        value,
        label: names.risk[value],
      })),
    },
    {
      ...{ name: 'confirmation', kind: 'select', label: t('Confirmation') },
      options: [
        { value: 'none', label: t('None') },
        { value: 'requester', label: t('The person who asks confirms') },
        { value: 'approval', label: t('The team approves') },
      ],
    },
    {
      ...{ name: 'confirmationTemplate', kind: 'json', label: t('Texts of the confirmation') },
      when: (values) => values['confirmation'] !== 'none',
      hint: t('One title and one body by language. {mark} is replaced with an argument.', {
        mark: '{order_id}',
      }),
    },
    ...(isGenerated
      ? []
      : ([
          { name: 'inputSchema', kind: 'json', label: t('Arguments (JSON Schema)') },
          {
            ...{ name: 'requestMapping', kind: 'json', label: t('Request'), when: isHttp },
            hint: t('Method, path, query and body, filled with the arguments'),
          },
          {
            ...{ name: 'sqlText', kind: 'long', label: t('SQL query'), when: isDatabase },
            hint: t('One SELECT, with its arguments as :name'),
          },
          {
            ...{ name: 'bindings', kind: 'lines', label: t('Arguments that Escale fills') },
            hint: t('One per line, such as: customer_id = customer.external_id'),
          },
          {
            ...{ name: 'ownershipPointer', kind: 'text', label: t('Owner in the answer') },
            hint: t('Path to the customer in the answer, such as /customer/id'),
          },
          {
            ...{ name: 'ownershipClaim', kind: 'select', label: t('Must be equal to') },
            when: (values) => values['ownershipPointer'] !== '',
            options: ['customer.external_id', 'customer.id', 'customer.email'].map((value) => ({
              value,
              label: value,
            })),
          },
          {
            ...{ name: 'outputFields', kind: 'lines', label: t('Fields the model sees') },
            hint: t('One path per line, such as /status. Everything else is dropped.'),
          },
        ] satisfies FormField[])),
    {
      ...{ name: 'redactedFields', kind: 'lines', label: t('Fields hidden in the audit trail') },
    },
    {
      ...{ name: 'rateLimitPerMinute', kind: 'number', label: t('Calls per minute') },
      ...{ min: 1, max: 1000, required: true },
    },
  ];
  return (
    <RecordForm
      fields={fields}
      values={{
        ...spec,
        name: draft.name,
        kind: draft.kind,
        connectorId: draft.connectorId ?? '',
        confirmationTemplate: spec.confirmationTemplate ?? { en: { title: '', body: '' } },
        bindings: spec.bindings.map(({ parameter, claim }) => `${parameter} = ${claim}`),
        ownershipPointer: spec.ownership?.pointer ?? '',
        ownershipClaim: spec.ownership?.claim ?? 'customer.external_id',
      }}
      submit={t('Save as a draft')}
      {...(onCancel ? { onCancel } : {})}
      onSave={(values) => onSave(draftOf(draft, values, isGenerated))}
    />
  );
}

/** Builds the draft from the fields of the form. */
function draftOf(draft: Draft, values: Record<string, unknown>, isGenerated: boolean): Draft {
  const kind = (values['kind'] ?? draft.kind) as Draft['kind'];
  const pointer = values['ownershipPointer'] as string | null | undefined;
  const pick = <K extends keyof Spec>(name: K): Spec[K] =>
    (values[name] === undefined ? draft.spec[name] : values[name]) as Spec[K];
  return {
    name: String(values['name'] ?? draft.name),
    kind,
    connectorId: kind === 'client' ? null : ((values['connectorId'] as string | null) ?? null),
    spec: {
      ...draft.spec,
      title: pick('title') ?? '',
      description: pick('description') ?? '',
      audiences: pick('audiences'),
      roles: pick('roles'),
      risk: pick('risk'),
      confirmation: pick('confirmation'),
      confirmationTemplate: values['confirmation'] === 'none' ? null : pick('confirmationTemplate'),
      redactedFields: pick('redactedFields'),
      rateLimitPerMinute: pick('rateLimitPerMinute'),
      ...(isGenerated
        ? {}
        : {
            inputSchema: pick('inputSchema') ?? {},
            requestMapping: kind === 'http' ? pick('requestMapping') : null,
            sqlText: kind === 'database' ? pick('sqlText') : null,
            databaseOperation: kind === 'database' ? { operation: 'query' as const } : null,
            bindings: bindingsOf(values['bindings']),
            ownership: pointer
              ? { pointer, claim: (values['ownershipClaim'] ?? 'customer.external_id') as Claim }
              : null,
            outputFields: pick('outputFields'),
          }),
    },
  };
}
