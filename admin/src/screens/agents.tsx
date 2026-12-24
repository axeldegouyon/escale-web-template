import type { Schemas } from '@escale/sdk';
import { useMemo, useState, type ReactNode } from 'react';
import { ChatView } from '../../../shared/src/chat/chat-view.tsx';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import {
  Await,
  Badge,
  Button,
  Dialog,
  ErrorNote,
  Note,
  Select,
  TextField,
} from '../../../shared/src/ui.tsx';
import { CustomerPicker } from '../forms/customer-picker.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Diff, Tabs, useAudiences, useNames } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';
import { AgentForm } from './agent-form.tsx';
import { SimulationResults } from './simulation-results.tsx';

type Version = Schemas['AgentVersion'];
type Audience = Schemas['Audience'];

/** The agent of each audience, version by version. */
export default function Agents({ parts, query }: ScreenProps): ReactNode {
  const { t } = useI18n();
  const audiences = useAudiences();
  const audience = audiences.find(({ value }) => value === parts[0])?.value ?? 'customer';
  return (
    <div className="stack">
      <h1>{t('Agents and procedures')}</h1>
      <Tabs
        label={t('Agents and procedures')}
        current={audience}
        tabs={audiences.map(({ value, label }) => ({
          key: value,
          label,
          path: `/agents/${value}`,
        }))}
      />
      <AgentOf key={audience} audience={audience} versionId={query.get('version')} />
    </div>
  );
}

function AgentOf(props: { audience: Audience; versionId: string | null }): ReactNode {
  const { audience, versionId } = props;
  const { client } = useSession();
  const { t, date } = useI18n();
  const versions = useLoad(
    () => client.call('listAgentVersions', { path: { audience } }),
    versionId ?? '',
  );
  const [editing, setEditing] = useState(false);
  const context = useAgentContext();
  return (
    <Await state={versions}>
      {({ items }) => {
        const live = items.find((version) => version.published);
        const shown = items.find((version) => version.id === versionId) ?? live ?? items[0];
        if (!shown || !context) return <p className="loading">{t('Loading…')}</p>;
        if (editing) {
          return (
            <AgentForm
              key={shown.id}
              audience={audience}
              config={shown.config}
              context={context}
              onCancel={() => setEditing(false)}
              onSave={async (body) => {
                const saved = await client.call('saveAgent', { path: { audience }, body });
                setEditing(false);
                navigate(`/agents/${audience}?version=${saved.id}`);
              }}
            />
          );
        }
        return (
          <div className="stack">
            <div className="row end">
              <Select
                label={t('Version')}
                value={shown.id}
                onValue={(id) => navigate(`/agents/${audience}?version=${id}`)}
                options={items.map((version) => ({
                  value: version.id,
                  label: `${version.version} · ${date(version.createdAt)}${version.published ? ` · ${t('published')}` : ''}`,
                }))}
              />
              <Button onClick={() => setEditing(true)}>{t('Edit as a new version')}</Button>
            </div>
            <VersionView
              key={shown.id}
              version={shown}
              live={live ?? null}
              context={context}
              reload={versions.reload}
            />
          </div>
        );
      }}
    </Await>
  );
}

/** Names of what an agent refers to by ID. */
export interface AgentContext {
  tools: Schemas['Tool'][];
  collections: Schemas['Collection'][];
  categories: Schemas['Category'][];
}

function useAgentContext(): AgentContext | null {
  const { client } = useSession();
  const context = useLoad(async () => {
    const [tools, collections, categories] = await Promise.all([
      client.call('listTools'),
      client.call('listCollections'),
      client.call('listCategories'),
    ]);
    return { tools: tools.items, collections: collections.items, categories: categories.items };
  });
  return context.data;
}

/** Replaces the IDs with names, so that a person can compare two versions. */
function readable(config: Schemas['AgentInput'], context: AgentContext): object {
  const name = (list: { id: string; name: string }[], id: string): string =>
    list.find((item) => item.id === id)?.name ?? id;
  const { toolIds, collectionIds, ...rest } = config;
  return {
    ...rest,
    tools: toolIds.map((id) => name(context.tools, id)).toSorted(),
    collections: collectionIds.map((id) => name(context.collections, id)).toSorted(),
  };
}

function VersionView(props: {
  version: Version;
  live: Version | null;
  context: AgentContext;
  reload: () => void;
}): ReactNode {
  const { version, live, context, reload } = props;
  const { config } = version;
  const { client } = useSession();
  const { t } = useI18n();
  const [trying, setTrying] = useState(false);
  const results = useLoad(
    () => client.call('listSimulationResults', { path: { id: version.id } }),
    version.id,
  );
  const simulate = useChange(async () => {
    const { items } = await client.call('runSimulations', { path: { id: version.id }, body: {} });
    results.set({ items });
  });
  const failing = results.data?.items.some((result) => !result.passed) ?? false;
  const [override, setOverride] = useState('');
  const publish = useChange(async () => {
    const body = override.trim() ? { override: override.trim() } : {};
    const done = await client.call('publishAgent', { path: { id: version.id }, body });
    results.set({ items: done.results });
    reload();
  });
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <h2 className="grow">{config.name}</h2>
          {version.published && <Badge kind="good">{t('Published')}</Badge>}
        </div>
        <pre tabIndex={0}>{config.systemPrompt}</pre>
        <p className="muted">
          {t('Tools: {tools} · Collections: {collections} · Procedures: {procedures}', {
            tools: config.toolIds.length,
            collections: config.collectionIds.length,
            procedures: config.procedures.length,
          })}
        </p>
        {config.procedures.map((procedure) => (
          <details key={procedure.name}>
            <summary>
              {procedure.name} {!procedure.enabled && <Badge>{t('Off')}</Badge>}
            </summary>
            <p>{procedure.trigger}</p>
            <ol>
              {procedure.steps.map((step, index) => (
                <li key={index}>
                  <strong>{step.title}</strong> – {step.instructions}{' '}
                  {step.tools && <span className="muted">({step.tools.join(', ')})</span>}
                </li>
              ))}
            </ol>
            {procedure.rules.map((rule, index) => (
              <p key={index}>
                <Badge kind="warning">{rule.tool}</Badge> {rule.message}
              </p>
            ))}
          </details>
        ))}
      </section>
      <section className="panel stack">
        <div className="row">
          <h2 className="grow">{t('Simulations')}</h2>
          <Button icon="test" busy={simulate.busy} onClick={() => void simulate.run()}>
            {t('Run them')}
          </Button>
          <Button icon="chat" onClick={() => setTrying(true)}>
            {t('Try it in a chat')}
          </Button>
        </div>
        <ErrorNote error={simulate.error} />
        <Await state={results}>{({ items }) => <SimulationResults results={items} />}</Await>
      </section>
      {!version.published && (
        <section className="panel stack">
          <h2>{t('What changes with this version')}</h2>
          <Diff
            before={live ? readable(live.config, context) : {}}
            after={readable(config, context)}
          />
          {failing && (
            <TextField
              label={t('Why publish although simulations fail')}
              hint={t('Kept in the audit trail')}
              maxLength={500}
              value={override}
              onText={setOverride}
            />
          )}
          <ErrorNote error={publish.error} />
          <Button kind="primary" busy={publish.busy} onClick={() => void publish.run()}>
            {t('Publish version {n}', { n: version.version })}
          </Button>
        </section>
      )}
      {trying && <Preview version={version} onClose={() => setTrying(false)} />}
    </>
  );
}

/** A chat with a version that is not published, as one of its people would have it. */
function Preview({ version, onClose }: { version: Version; onClose: () => void }): ReactNode {
  const { client } = useSession();
  const { t, language } = useI18n();
  const { audience: names } = useNames();
  const [customerId, setCustomerId] = useState('');
  const isCustomer = version.audience === 'customer';
  const options = useMemo(
    () => ({
      language,
      preview: { agentVersionId: version.id, ...(customerId ? { customerId } : {}) },
    }),
    [language, version.id, customerId],
  );
  return (
    <Dialog title={t('Try it in a chat')} onClose={onClose} wide>
      <div className="stack">
        <Note>{t('Nothing changes in your app: actions are only shown.')}</Note>
        {isCustomer && <CustomerPicker value={customerId} onValue={setCustomerId} />}
        {(!isCustomer || customerId) && (
          <div className="preview">
            <ChatView
              key={customerId}
              client={client}
              options={options}
              storageKey={null}
              title={`${names[version.audience]} · ${version.config.name}`}
              examples={[]}
              files={null}
              forCustomer={false}
              onTicket={() => undefined}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
