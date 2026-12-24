import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import {
  Await,
  Badge,
  Button,
  Checkbox,
  ErrorNote,
  Note,
  Select,
  TextField,
} from '../../../shared/src/ui.tsx';
import { Diff, useAudiences } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';

type Policy = Schemas['DataPolicyInput'];
type Resource = Schemas['DataResource'];
type Column = Schemas['PolicyColumn'];
type Audience = Schemas['Audience'];
const OPERATIONS = ['read', 'update', 'insert', 'delete'] as const;
const USES = ['read', 'write', 'filter'] as const;

/** Keeps what a policy says, without what the server adds to it. */
function inputOf({ customerTable, customerKeyColumn, resources }: Policy): Policy {
  return {
    customerTable,
    customerKeyColumn,
    resources: resources.map(({ id: _id, ...resource }) => resource),
  };
}

/** What the agents may read and change in a database, version by version. */
export function DataPolicies(props: {
  connector: Schemas['Connector'];
  policyId: string | null;
  reload: () => void;
}): ReactNode {
  const { connector, policyId, reload } = props;
  const { client } = useSession();
  const { t, date } = useI18n();
  const path = { id: connector.id };
  const list = useLoad(() => client.call('listDataPolicies', { path }), policyId ?? '');
  const [draft, setDraft] = useState<{ policy: Policy; notes: string[] } | null>(null);
  const suggest = useChange(async () => {
    const { notes, ...policy } = await client.call('suggestDataPolicy', { path });
    setDraft({ policy, notes });
  });
  const shownId = policyId ?? connector.publishedPolicyId;
  return (
    <section className="stack">
      <h2>{t('Data policy')}</h2>
      <p>{t('It says which tables, rows and columns the agents may use. Its tools follow it.')}</p>
      <div className="row end">
        <Button busy={suggest.busy} onClick={() => void suggest.run()}>
          {t('Draft one from the schema')}
        </Button>
        {(list.data?.items.length ?? 0) > 0 && (
          <Select
            label={t('Version')}
            value={shownId ?? ''}
            onValue={(id) => navigate(`/connectors/${connector.id}?policy=${id}`)}
            options={[
              ...(shownId ? [] : [{ value: '', label: t('Choose…') }]),
              ...list.data!.items.map((item) => ({
                value: item.id,
                label: `${item.version} · ${date(item.createdAt)}${item.id === connector.publishedPolicyId ? ` · ${t('published')}` : ''}`,
              })),
            ]}
          />
        )}
      </div>
      <ErrorNote error={suggest.error} />
      {draft ? (
        <>
          {draft.notes.length > 0 && (
            <Note>
              <ul>
                {draft.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </Note>
          )}
          <PolicyEditor
            policy={draft.policy}
            onCancel={() => setDraft(null)}
            onSave={async (policy) => {
              const saved = await client.call('createDataPolicy', { path, body: policy });
              setDraft(null);
              navigate(`/connectors/${connector.id}?policy=${saved.id}`);
            }}
          />
        </>
      ) : (
        shownId && (
          <PolicyReview
            key={shownId}
            id={shownId}
            liveId={connector.publishedPolicyId}
            onEdit={(policy) => setDraft({ policy: inputOf(policy), notes: [] })}
            onPublished={reload}
          />
        )
      )}
    </section>
  );
}

function PolicyReview(props: {
  id: string;
  liveId: string | null;
  onEdit: (policy: Policy) => void;
  onPublished: () => void;
}): ReactNode {
  const { id, liveId, onEdit, onPublished } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const read = (policyId: string) => client.call('getDataPolicy', { path: { id: policyId } });
  const review = useLoad(() => read(id), id);
  const live = useLoad(async () => ({ policy: liveId ? await read(liveId) : null }), liveId ?? '');
  const publish = useChange(async () => {
    await client.call('publishDataPolicy', { path: { id } });
    onPublished();
  });
  return (
    <Await state={review}>
      {(data) => (
        <div className="stack">
          {data.problems.length > 0 && (
            <Note kind="warning">
              {t('This version cannot be published:')}
              <ul>
                {data.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </Note>
          )}
          {data.warnings.length > 0 && (
            <Note kind="warning">
              <ul>
                {data.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </Note>
          )}
          <section className="panel stack">
            <h3>{t('Tools it makes')}</h3>
            <ul>
              {data.tools.map(({ name, spec }) => (
                <li key={name}>
                  <strong>{name}</strong> – {spec.description}
                </li>
              ))}
            </ul>
          </section>
          {id !== liveId && (
            <section className="panel stack">
              <h3>{t('What changes with this version')}</h3>
              <Diff
                before={live.data?.policy ? inputOf(live.data.policy) : {}}
                after={inputOf(data)}
              />
              <p className="muted">
                {t('Publishing also publishes its tools. Give them to an agent afterwards.')}
              </p>
              <ErrorNote error={publish.error} />
              <Button
                kind="primary"
                busy={publish.busy}
                disabled={data.problems.length > 0}
                onClick={() => void publish.run()}
              >
                {t('Publish version {n}', { n: data.version })}
              </Button>
            </section>
          )}
          {id === liveId && (
            <p>
              <Badge kind="good">{t('Published')}</Badge>
            </p>
          )}
          <Button onClick={() => onEdit(data)}>{t('Edit as a new version')}</Button>
        </div>
      )}
    </Await>
  );
}

function PolicyEditor(props: {
  policy: Policy;
  onSave: (policy: Policy) => Promise<unknown>;
  onCancel: () => void;
}): ReactNode {
  const { onSave, onCancel } = props;
  const { t } = useI18n();
  const [policy, setPolicy] = useState(props.policy);
  const save = useChange(() => onSave(policy));
  const setResource = (index: number, resource: Resource | null): void =>
    setPolicy((old) => ({
      ...old,
      resources: resource ? old.resources.with(index, resource) : old.resources.toSpliced(index, 1),
    }));
  return (
    <div className="stack">
      <div className="columns">
        <TextField
          label={t('Table of the customers')}
          value={policy.customerTable}
          onText={(customerTable) => setPolicy({ ...policy, customerTable })}
        />
        <TextField
          label={t('Column that identifies them')}
          hint={t('It holds the value your app sends in the "sub" of its tokens.')}
          value={policy.customerKeyColumn}
          onText={(customerKeyColumn) => setPolicy({ ...policy, customerKeyColumn })}
        />
      </div>
      {policy.resources.map((resource, index) => (
        <ResourceEditor
          key={`${resource.tableName}-${index}`}
          resource={resource}
          onChange={(changed) => setResource(index, changed)}
        />
      ))}
      <ErrorNote error={save.error} />
      <div className="row">
        <Button kind="primary" busy={save.busy} onClick={() => void save.run()}>
          {t('Save and review')}
        </Button>
        <Button onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </div>
  );
}

function toggled<T>(list: readonly T[], item: T, on: boolean): T[] {
  return on ? [...list, item] : list.filter((value) => value !== item);
}

function ResourceEditor(props: {
  resource: Resource;
  onChange: (resource: Resource | null) => void;
}): ReactNode {
  const { resource, onChange } = props;
  const { t } = useI18n();
  const audiences = useAudiences();
  const names = {
    read: t('Read'),
    update: t('Change'),
    insert: t('Add'),
    delete: t('Delete'),
    write: t('Change'),
    filter: t('Search by'),
  };
  const setOperation = (audience: Audience, operation: 'read', on: boolean): void => {
    const operations = toggled(resource.operations[audience] ?? [], operation, on);
    onChange({ ...resource, operations: { ...resource.operations, [audience]: operations } });
  };
  const setColumn = (index: number, column: Column): void =>
    onChange({ ...resource, columns: resource.columns.with(index, column) });
  const path = (resource.ownershipPath ?? [])
    .map((hop) =>
      hop.references
        ? `${hop.column} → ${hop.references.table}.${hop.references.column}`
        : hop.column,
    )
    .join(' → ');
  return (
    <section className="panel">
      <details>
        <summary>
          {resource.tableName} {resource.protected && <Badge>{t('Never changed')}</Badge>}
        </summary>
        <div className="stack">
          <div className="columns">
            <TextField
              label={t('Name in the tools')}
              value={resource.label}
              onText={(label) => onChange({ ...resource, label })}
            />
            <TextField
              label={t('Description for the model')}
              value={resource.description}
              onText={(description) => onChange({ ...resource, description })}
            />
            <Select
              label={t('Rows')}
              value={resource.scope}
              onValue={(scope) => onChange({ ...resource, scope })}
              options={[
                { value: 'owned', label: t('Those of the customer') },
                { value: 'public', label: t('All, for everybody') },
                { value: 'staff', label: t('For the team only') },
              ]}
            />
          </div>
          {resource.scope === 'owned' && (
            <p className="muted small">{t('Owner: {path}', { path: path || '–' })}</p>
          )}
          <Checkbox
            label={t('Never changed by an agent, such as prices and payments')}
            checked={resource.protected}
            onValue={(value) => onChange({ ...resource, protected: value })}
          />
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('Who')}</th>
                  {OPERATIONS.map((operation) => (
                    <th key={operation}>{names[operation]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {audiences.map(({ value: audience, label }) => (
                  <tr key={audience}>
                    <th scope="row">{label}</th>
                    {OPERATIONS.map((operation) => (
                      <td key={operation}>
                        <input
                          type="checkbox"
                          aria-label={`${label}: ${names[operation]}`}
                          checked={resource.operations[audience]?.includes(operation) ?? false}
                          onChange={(event) =>
                            setOperation(audience, operation as 'read', event.target.checked)
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('Column')}</th>
                  {USES.flatMap((use) =>
                    audiences.map(({ value, label }) => (
                      <th key={`${use}-${value}`}>
                        {names[use]}
                        <br />
                        {label}
                      </th>
                    )),
                  )}
                  <th>{t('Hidden in the audit trail')}</th>
                </tr>
              </thead>
              <tbody>
                {resource.columns.map((column, index) => (
                  <tr key={column.name}>
                    <th scope="row">{column.name}</th>
                    {USES.flatMap((use) =>
                      audiences.map(({ value, label }) => (
                        <td key={`${use}-${value}`}>
                          <input
                            type="checkbox"
                            aria-label={`${column.name}, ${names[use]}, ${label}`}
                            checked={column[use].includes(value)}
                            onChange={(event) =>
                              setColumn(index, {
                                ...column,
                                [use]: toggled(column[use], value, event.target.checked),
                              })
                            }
                          />
                        </td>
                      )),
                    )}
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`${column.name}, ${t('Hidden in the audit trail')}`}
                        checked={resource.redactedColumns.includes(column.name)}
                        onChange={(event) =>
                          onChange({
                            ...resource,
                            redactedColumns: toggled(
                              resource.redactedColumns,
                              column.name,
                              event.target.checked,
                            ),
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button kind="danger" onClick={() => onChange(null)}>
            {t('Leave this table out')}
          </Button>
        </div>
      </details>
    </section>
  );
}
