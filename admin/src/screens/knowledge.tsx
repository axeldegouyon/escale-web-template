import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Markdown } from '../../../shared/src/markdown.tsx';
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
import { RecordForm, type FormField } from '../forms/record-form.tsx';
import type { ScreenProps } from '../layout.tsx';
import { DangerButton, Pages, Tabs } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';

type Document = Schemas['Document'];

/** What the agents know: documents, suggestions and unanswered questions. */
export default function Knowledge({ parts, query }: ScreenProps): ReactNode {
  const { t } = useI18n();
  const { client } = useSession();
  const [tab = 'documents', id] = parts;
  const collections = useLoad(() => client.call('listCollections'));
  return (
    <div className="stack">
      <h1>{t('Knowledge')}</h1>
      <Tabs
        label={t('Knowledge')}
        current={tab}
        tabs={[
          { key: 'documents', path: '/knowledge', label: t('Documents') },
          { key: 'suggestions', path: '/knowledge/suggestions', label: t('Suggestions') },
          { key: 'gaps', path: '/knowledge/gaps', label: t('Without an answer') },
          { key: 'collections', path: '/knowledge/collections', label: t('Collections') },
          { key: 'search', path: '/knowledge/search', label: t('Search test') },
        ]}
      />
      <Await state={collections}>
        {({ items }) => {
          if (tab === 'suggestions') return <Suggestions collections={items} />;
          if (tab === 'gaps') return <Gaps />;
          if (tab === 'collections') {
            return <Collections collections={items} reload={collections.reload} />;
          }
          if (tab === 'search') return <SearchTest />;
          if (id) return <DocumentPage key={id} id={id} collections={items} query={query} />;
          return <Documents collections={items} query={query} />;
        }}
      </Await>
    </div>
  );
}

interface CollectionsProp {
  collections: Schemas['Collection'][];
}

function useDocumentStatus(): Record<Document['status'], string> {
  const { t } = useI18n();
  return { draft: t('Draft'), published: t('Published'), archived: t('Archived') };
}

function Documents(props: CollectionsProp & { query: URLSearchParams }): ReactNode {
  const { collections, query } = props;
  const { client } = useSession();
  const { t, ago } = useI18n();
  const statuses = useDocumentStatus();
  const collectionId = query.get('collection') ?? '';
  const status = query.get('status') ?? '';
  const [q, setQ] = useState('');
  const wanted = Object.fromEntries(
    Object.entries({ collectionId, status, q }).filter(([, value]) => value),
  );
  const go = (name: string, value: string): void => {
    const next = new URLSearchParams(query);
    next.set(name, value);
    navigate(`/knowledge?${next.toString()}`);
  };
  if (collections.length === 0) {
    return (
      <Note>
        {t('Start with a collection, which groups documents.')}{' '}
        <a href="#/knowledge/collections">{t('Collections')}</a>
      </Note>
    );
  }
  return (
    <>
      <div className="row end">
        <div className="grow">
          <TextField label={t('Search')} type="search" value={q} onText={setQ} />
        </div>
        <Select
          label={t('Collection')}
          value={collectionId}
          onValue={(value) => go('collection', value)}
          options={[
            { value: '', label: t('All') },
            ...collections.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
        <Select
          label={t('Status')}
          value={status}
          onValue={(value) => go('status', value)}
          options={[
            { value: '', label: t('Any') },
            ...Object.entries(statuses).map(([value, label]) => ({ value, label })),
          ]}
        />
        <a className="button primary" href="#/knowledge/documents/new">
          {t('Write a document')}
        </a>
      </div>
      <Pages
        filter={JSON.stringify(wanted)}
        load={(cursor) =>
          client.call('listDocuments', {
            query: { ...wanted, limit: 50, ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(documents) => (
          <ul className="thread">
            {documents.map((document) => (
              <li key={document.id} className="panel row">
                <a className="grow" href={`#/knowledge/documents/${document.id}`}>
                  {document.title}
                </a>
                <span className="muted small">
                  {document.language} · {ago(document.updatedAt)}
                </span>
                <Badge kind={document.status === 'published' ? 'good' : 'neutral'}>
                  {statuses[document.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Pages>
    </>
  );
}

/** Reads a text file as a document of the kind the server converts. */
async function documentOf(file: File): Promise<{ title: string; body: string; format: string }> {
  const [, name = file.name, extension = ''] = /^(.*)\.(\w+)$/.exec(file.name) ?? [];
  const format = /^html?$/i.test(extension)
    ? 'html'
    : /^txt$/i.test(extension)
      ? 'text'
      : 'markdown';
  return { title: name, body: await file.text(), format };
}

function DocumentPage(props: CollectionsProp & { id: string; query: URLSearchParams }): ReactNode {
  const { id, collections, query } = props;
  const { client, config } = useSession();
  const { t } = useI18n();
  const statuses = useDocumentStatus();
  const isNew = id === 'new';
  const [imported, setImported] = useState<{ title: string; body: string; format: string } | null>(
    null,
  );
  const document = useLoad(
    async () =>
      (isNew ? {} : await client.call('getDocument', { path: { id } })) as Partial<Document>,
    id,
  );
  const fields: FormField[] = [
    { name: 'title', kind: 'text', label: t('Title'), required: true },
    {
      ...{ name: 'collectionId', kind: 'select', label: t('Collection') },
      options: collections.map((item) => ({ value: item.id, label: item.name })),
    },
    ...(isNew
      ? ([
          {
            ...{ name: 'language', kind: 'select', label: t('Language') },
            options: config.languages.map((value) => ({ value, label: value })),
          },
        ] satisfies FormField[])
      : []),
    { name: 'body', kind: 'long', label: t('Text, in Markdown'), required: true },
    {
      ...{ name: 'sourceUrl', kind: 'url', label: t('Public page') },
      hint: t('Shown under the answers that use this document'),
    },
    {
      ...{ name: 'status', kind: 'select', label: t('Status') },
      options: Object.entries(statuses).map(([value, label]) => ({ value, label })),
    },
  ];
  return (
    <Await state={document}>
      {(data) => (
        <div className="split">
          <section className="panel stack">
            <h2>{isNew ? t('Write a document') : data.title}</h2>
            {isNew && (
              <label className="button">
                {t('Import a file (Markdown, text or HTML)')}
                <input
                  type="file"
                  className="visually-hidden"
                  accept=".md,.markdown,.txt,.html,.htm"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void documentOf(file).then(setImported);
                  }}
                />
              </label>
            )}
            <RecordForm
              key={`${data.updatedAt ?? ''}${imported?.title ?? ''}`}
              fields={fields}
              values={{
                ...{ collectionId: query.get('collection') ?? collections[0]?.id },
                ...{ language: config.defaultLanguage, status: 'draft', title: query.get('title') },
                ...data,
                ...imported,
              }}
              submit={t('Save')}
              onSave={async (values) => {
                if (isNew) {
                  const format = imported?.format ?? 'markdown';
                  const input = { ...values, format } as Schemas['DocumentInput'];
                  const { items } = await client.call('saveDocuments', {
                    body: { documents: [input] },
                  });
                  navigate(`/knowledge/documents/${items[0]!.id}`);
                } else {
                  document.set(await client.call('updateDocument', { path: { id }, body: values }));
                }
              }}
            />
          </section>
          {!isNew && (
            <aside className="panel stack">
              <h2>{t('As people see it')}</h2>
              <Markdown text={data.body ?? ''} />
              <DangerButton
                label={t('Delete')}
                question={t('The agents forget it at once.')}
                onRun={async () => {
                  await client.call('deleteDocument', { path: { id } });
                  navigate('/knowledge');
                }}
              />
            </aside>
          )}
        </div>
      )}
    </Await>
  );
}

function Suggestions({ collections }: CollectionsProp): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  return (
    <>
      <p className="muted">
        {t('Every night, Escale drafts what the team answered and no document says.')}
      </p>
      <Pages
        filter=""
        load={(cursor) =>
          client.call('listSuggestions', {
            query: { status: 'pending', limit: 20, ...(cursor ? { cursor } : {}) },
          })
        }
        empty={t('Nothing here.')}
      >
        {(suggestions, reload) =>
          suggestions.map((suggestion) => (
            <section key={suggestion.id} className="panel stack">
              {suggestion.piiFlagged && (
                <Note kind="warning">
                  {t('This text may hold personal data. Read it well before you publish it.')}
                </Note>
              )}
              {suggestion.sourceTicketId && (
                <a href={`#/tickets/${suggestion.sourceTicketId}`}>
                  {t('See the ticket behind it')}
                </a>
              )}
              <RecordForm
                fields={[
                  { name: 'title', kind: 'text', label: t('Title'), required: true },
                  { name: 'body', kind: 'long', label: t('Text, in Markdown'), required: true },
                  {
                    ...{ name: 'collectionId', kind: 'select', label: t('Collection') },
                    options: collections.map((item) => ({ value: item.id, label: item.name })),
                  },
                  {
                    ...{ name: 'status', kind: 'select', label: t('Then') },
                    options: [
                      { value: 'published', label: t('Publish it') },
                      { value: 'draft', label: t('Keep it as a draft') },
                    ],
                  },
                ]}
                values={{ ...suggestion, status: 'published' }}
                submit={t('Accept')}
                onSave={async (body) => {
                  await client.call('acceptSuggestion', { path: { id: suggestion.id }, body });
                  reload();
                }}
              />
              <DropButton
                onDrop={() => client.call('dropSuggestion', { path: { id: suggestion.id } })}
                onDone={reload}
              />
            </section>
          ))
        }
      </Pages>
    </>
  );
}

function DropButton(props: { onDrop: () => Promise<unknown>; onDone: () => void }): ReactNode {
  const { t } = useI18n();
  const drop = useChange(async () => {
    await props.onDrop();
    props.onDone();
  });
  return (
    <>
      <Button busy={drop.busy} onClick={() => void drop.run()}>
        {t('Drop it')}
      </Button>
      <ErrorNote error={drop.error} />
    </>
  );
}

function Gaps(): ReactNode {
  const { client } = useSession();
  const { t, ago } = useI18n();
  const gaps = useLoad(() => client.call('listGaps'));
  return (
    <Await state={gaps}>
      {({ items }) =>
        items.length === 0 ? (
          <p className="muted">{t('Every search found something.')}</p>
        ) : (
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('Search')}</th>
                  <th>{t('Times')}</th>
                  <th>{t('Last')}</th>
                  <th>{t('Decision')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((gap) => (
                  <tr key={gap.id}>
                    <th scope="row">{gap.query}</th>
                    <td>{gap.count}</td>
                    <td>{ago(gap.lastSeenAt)}</td>
                    <td>
                      <div className="row">
                        <a
                          className="button"
                          href={`#/knowledge/documents/new?title=${encodeURIComponent(gap.query)}`}
                        >
                          {t('Write a document')}
                        </a>
                        <DropButton
                          onDrop={() => client.call('dropGap', { path: { id: gap.id } })}
                          onDone={gaps.reload}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </Await>
  );
}

function Collections(props: CollectionsProp & { reload: () => void }): ReactNode {
  const { collections, reload } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const [editing, setEditing] = useState<Schemas['Collection'] | 'new' | null>(null);
  const index = useLoad(() => client.call('getIndexStatus'));
  const rebuild = useChange(async () => {
    await client.call('rebuildIndex');
    index.reload();
  });
  return (
    <>
      <div className="row">
        <Button kind="primary" onClick={() => setEditing('new')}>
          {t('New collection')}
        </Button>
      </div>
      <ul className="thread">
        {collections.map((collection) => (
          <li key={collection.id} className="panel row">
            <a className="grow" href={`#/knowledge?collection=${collection.id}`}>
              {collection.name}
            </a>
            <span className="muted">
              {t('Documents: {n}', { n: collection.documentCount ?? 0 })}
            </span>
            <Button onClick={() => setEditing(collection)}>{t('Edit')}</Button>
            <DangerButton
              label={t('Delete')}
              question={t('All its documents are deleted too.')}
              onRun={async () => {
                await client.call('deleteCollection', { path: { id: collection.id } });
                reload();
              }}
            />
          </li>
        ))}
      </ul>
      <section className="panel stack">
        <h2>{t('Search by meaning')}</h2>
        <Await state={index}>
          {({ active, building, outdated }) => (
            <>
              <p>
                {active
                  ? t('Uses {model}: {done} of {total} passages.', {
                      model: active.model,
                      done: active.done,
                      total: active.total,
                    })
                  : t(
                      'Off: choose a model for embeddings in the settings. Search uses words only.',
                    )}
              </p>
              {building && (
                <p>
                  {t('Building with {model}: {done} of {total} passages.', {
                    model: building.model,
                    done: building.done,
                    total: building.total,
                  })}
                </p>
              )}
              {outdated && (
                <Note kind="warning">{t('The model has changed: build it again.')}</Note>
              )}
            </>
          )}
        </Await>
        <ErrorNote error={rebuild.error} />
        <Button busy={rebuild.busy} onClick={() => void rebuild.run()}>
          {t('Build it again')}
        </Button>
      </section>
      {editing && (
        <Dialog
          title={editing === 'new' ? t('New collection') : editing.name}
          onClose={() => setEditing(null)}
        >
          <RecordForm
            fields={[
              { name: 'name', kind: 'text', label: t('Name'), required: true },
              { name: 'description', kind: 'long', label: t('Description') },
            ]}
            values={editing === 'new' ? {} : editing}
            submit={t('Save')}
            onSave={async (values) => {
              const body = values as Schemas['CollectionInput'];
              if (editing === 'new') await client.call('createCollection', { body });
              else await client.call('updateCollection', { path: { id: editing.id }, body });
              setEditing(null);
              reload();
            }}
          />
        </Dialog>
      )}
    </>
  );
}

function SearchTest(): ReactNode {
  const { client, config } = useSession();
  const { t, number } = useI18n();
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState(config.defaultLanguage);
  const [result, setResult] = useState<{ passages: Schemas['Passage'][]; isGap: boolean } | null>(
    null,
  );
  const search = useChange(async () => {
    setResult(await client.call('searchKnowledge', { body: { query, language } }));
  });
  return (
    <>
      <form
        className="row end"
        onSubmit={(event) => {
          event.preventDefault();
          void search.run();
        }}
      >
        <div className="grow">
          <TextField label={t('Question')} required value={query} onText={setQuery} />
        </div>
        <Select
          label={t('Language')}
          value={language}
          onValue={setLanguage}
          options={config.languages.map((value) => ({ value, label: value }))}
        />
        <Button kind="primary" type="submit" busy={search.busy}>
          {t('Search')}
        </Button>
      </form>
      <ErrorNote error={search.error} />
      {result?.isGap && (
        <Note kind="warning">{t('Nothing fits well: an agent would say it does not know.')}</Note>
      )}
      {result?.passages.map((passage, index) => (
        <section key={index} className="panel stack">
          <h2>
            <a href={`#/knowledge/documents/${passage.documentId}`}>{passage.title}</a>
          </h2>
          <p className="muted">
            {passage.heading} · {t('Score {n}', { n: number(passage.score, 3) })}
          </p>
          <Markdown text={passage.content} />
        </section>
      ))}
    </>
  );
}
