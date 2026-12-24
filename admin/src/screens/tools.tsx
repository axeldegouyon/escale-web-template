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
} from '../../../shared/src/ui.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Diff, useNames } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';
import { TestBench } from './test-bench.tsx';
import { newSpec, ToolForm } from './tool-form.tsx';

type Tool = Schemas['Tool'];

/** The tools of the agents: the list, or one of them. */
export default function Tools({ parts, query }: ScreenProps): ReactNode {
  const [id] = parts;
  if (id === 'new') return <NewTool />;
  if (id) return <ToolPage key={id} id={id} versionId={query.get('version')} />;
  return <ToolList />;
}

function ToolList(): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const { audience, risk } = useNames();
  const tools = useLoad(() => client.call('listTools'));
  const [kind, setKind] = useState<'' | Tool['kind']>('');
  const toggle = useChange(async (tool: Tool) => {
    await client.call('enableTool', { path: { id: tool.id }, body: { enabled: !tool.enabled } });
    tools.reload();
  });
  return (
    <div className="stack">
      <div className="row end">
        <h1 className="grow">{t('Tools')}</h1>
        <Select
          label={t('Kind')}
          value={kind}
          onValue={setKind}
          options={[
            { value: '', label: t('All') },
            { value: 'builtin', label: t('Built in') },
            { value: 'http', label: 'HTTP' },
            { value: 'database', label: t('Database') },
            { value: 'client', label: t('In the page') },
          ]}
        />
        <a className="button primary" href="#/tools/new">
          {t('New tool')}
        </a>
      </div>
      <ErrorNote error={toggle.error} />
      <Await state={tools}>
        {({ items }) => (
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('Tool')}</th>
                  <th>{t('Used by')}</th>
                  <th>{t('Risk')}</th>
                  <th>{t('Version')}</th>
                  <th>{t('On')}</th>
                </tr>
              </thead>
              <tbody>
                {items
                  .filter((tool) => kind === '' || tool.kind === kind)
                  .map((tool) => (
                    <tr key={tool.id}>
                      <th scope="row">
                        <a href={`#/tools/${tool.id}`}>{tool.name}</a>
                        <br />
                        <span className="muted small">{tool.published?.title}</span>
                      </th>
                      <td>
                        {tool.published?.audiences.map((name) => audience[name]).join(', ') ?? '–'}
                      </td>
                      <td>{tool.published ? risk[tool.published.risk] : '–'}</td>
                      <td>{tool.published?.version ?? <Badge>{t('Draft')}</Badge>}</td>
                      <td>
                        <Checkbox
                          label={t('On')}
                          checked={tool.enabled}
                          disabled={toggle.busy}
                          onValue={() => void toggle.run(tool)}
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Await>
    </div>
  );
}

function NewTool(): ReactNode {
  const { t } = useI18n();
  const { client } = useSession();
  return (
    <div className="stack">
      <h1>{t('New tool')}</h1>
      <Note>
        {t(
          'To read or change the database of your app, publish a data policy on its connection: it makes the tools for you.',
        )}{' '}
        <a href="#/connectors">{t('Connections')}</a>
      </Note>
      <ToolForm
        draft={{ name: '', kind: 'http', connectorId: null, spec: newSpec() }}
        isNew
        onSave={async (draft) => {
          const version = await client.call('saveTool', { body: draft });
          navigate(`/tools/${version.toolId}?version=${version.id}`);
        }}
      />
    </div>
  );
}

function ToolPage({ id, versionId }: { id: string; versionId: string | null }): ReactNode {
  const { client } = useSession();
  const details = useLoad(
    () => client.call('getTool', { path: { id } }),
    `${id} ${versionId ?? ''}`,
  );
  return (
    <Await state={details}>
      {(data) => <ToolView data={data} versionId={versionId} reload={details.reload} />}
    </Await>
  );
}

function ToolView(props: {
  data: Schemas['ToolDetails'];
  versionId: string | null;
  reload: () => void;
}): ReactNode {
  const { data, versionId, reload } = props;
  const { tool, versions } = data;
  const { client } = useSession();
  const { t, date } = useI18n();
  const [editing, setEditing] = useState(false);
  const live = versions.find((version) => version.published);
  const shown = versions.find((version) => version.id === versionId) ?? live ?? versions[0];
  const publish = useChange(async (version: Schemas['ToolVersion']) => {
    await client.call('publishTool', { path: { id: tool.id, versionId: version.id } });
    reload();
  });
  if (!shown) return <Note>{t('This tool has no version.')}</Note>;
  const isBuiltin = tool.kind === 'builtin';
  return (
    <div className="stack">
      <div className="row end">
        <h1 className="grow">{tool.name}</h1>
        <Select
          label={t('Version')}
          value={shown.id}
          onValue={(next) => navigate(`/tools/${tool.id}?version=${next}`)}
          options={versions.map((version) => ({
            value: version.id,
            label: `${version.version} · ${date(version.createdAt)}${version.published ? ` · ${t('published')}` : ''}`,
          }))}
        />
      </div>
      {shown.problems.length > 0 && (
        <Note kind="warning">
          {t('This version cannot be published:')}
          <ul>
            {shown.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Note>
      )}
      {editing ? (
        <ToolForm
          key={shown.id}
          draft={{
            name: tool.name,
            kind: tool.kind as Schemas['ToolDraft']['kind'],
            connectorId: tool.connectorId,
            spec: shown.spec,
          }}
          onCancel={() => setEditing(false)}
          onSave={async (draft) => {
            const version = await client.call('saveTool', { body: draft });
            setEditing(false);
            navigate(`/tools/${tool.id}?version=${version.id}`);
          }}
        />
      ) : (
        <>
          <Policy spec={shown.spec} />
          {!shown.published && (
            <section className="panel stack">
              <h2>{live ? t('What changes with this version') : t('New tool')}</h2>
              <Diff before={live?.spec ?? {}} after={shown.spec} />
              <ErrorNote error={publish.error} />
              <Button
                kind="primary"
                busy={publish.busy}
                disabled={shown.problems.length > 0}
                onClick={() => void publish.run(shown)}
              >
                {t('Publish version {n}', { n: shown.version })}
              </Button>
            </section>
          )}
          {isBuiltin ? (
            <Note>{t('Escale provides this tool: you can turn it off, not change it.')}</Note>
          ) : (
            <Button onClick={() => setEditing(true)}>{t('Edit as a new version')}</Button>
          )}
          <TestBench key={`test-${shown.id}`} version={shown} />
          <section className="panel">
            <details>
              <summary>{t('Whole definition')}</summary>
              <pre tabIndex={0}>{JSON.stringify(shown.spec, null, 2)}</pre>
            </details>
          </section>
        </>
      )}
    </div>
  );
}

/** What protects a tool, in plain words. */
function Policy({ spec }: { spec: Schemas['ToolSpec'] }): ReactNode {
  const { t, number, pick } = useI18n();
  const { audience, risk, role } = useNames();
  const confirmation = {
    none: t('None'),
    requester: t('The person who asks confirms'),
    approval: t('The team approves'),
  };
  const template = spec.confirmationTemplate ? pick(textsOf(spec), '') : null;
  const rows: [string, ReactNode][] = [
    [t('Description for the model'), spec.description],
    [t('Used by'), spec.audiences.map((name) => audience[name]).join(', ')],
    [t('Roles in the team'), spec.roles.map((name) => role[name]).join(', ')],
    [t('Risk'), risk[spec.risk]],
    [t('Confirmation'), confirmation[spec.confirmation]],
    [t('Text of the confirmation'), template ?? '–'],
    [
      t('Filled by Escale'),
      spec.bindings.map(({ parameter, claim }) => `${parameter} ← ${claim}`).join(', ') || '–',
    ],
    [
      t('Ownership check'),
      spec.ownership ? `${spec.ownership.pointer} = ${spec.ownership.claim}` : '–',
    ],
    [t('Fields the model sees'), spec.outputFields.join(', ') || '–'],
    [t('Fields hidden in the audit trail'), spec.redactedFields.join(', ') || '–'],
    [t('Calls per minute'), number(spec.rateLimitPerMinute)],
  ];
  return (
    <section className="panel">
      <h2>{spec.title}</h2>
      <div className="table-scroll" tabIndex={0}>
        <table>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function textsOf(spec: Schemas['ToolSpec']): Record<string, string> {
  return Object.fromEntries(
    Object.entries(spec.confirmationTemplate ?? {}).map(([language, { title, body }]) => [
      language,
      `${title} – ${body}`,
    ]),
  );
}
