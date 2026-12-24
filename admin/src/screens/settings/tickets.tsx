import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { Await, Badge, Button, Dialog } from '../../../../shared/src/ui.tsx';
import { RecordForm } from '../../forms/record-form.tsx';
import { DangerButton } from '../../parts.tsx';
import { useSession } from '../../session.tsx';

/** The categories a ticket can have. */
export function Categories(): ReactNode {
  const { client, config } = useSession();
  const { t, pick } = useI18n();
  const categories = useLoad(() => client.call('listCategories'));
  const [editing, setEditing] = useState<Schemas['Category'] | 'new' | null>(null);
  const current = editing === 'new' ? null : editing;
  return (
    <section className="panel stack">
      <div className="row">
        <h2 className="grow">{t('Categories')}</h2>
        <Button onClick={() => setEditing('new')}>{t('New category')}</Button>
      </div>
      <Await state={categories}>
        {({ items }) => (
          <>
            <ul className="thread">
              {items.map((category) => (
                <li key={category.id} className="row">
                  <span className="grow">
                    <strong>{pick(category.labels, category.key)}</strong>{' '}
                    <span className="muted">{category.key}</span>
                  </span>
                  {category.sensitive && <Badge kind="warning">{t('Sensitive')}</Badge>}
                  {!category.active && <Badge>{t('Off')}</Badge>}
                  <Button onClick={() => setEditing(category)}>{t('Edit')}</Button>
                </li>
              ))}
            </ul>
            {editing && (
              <Dialog
                title={current ? pick(current.labels, current.key) : t('New category')}
                onClose={() => setEditing(null)}
              >
                <RecordForm
                  values={{
                    ...(current ?? { position: items.length, active: true }),
                    ...Object.fromEntries(
                      config.languages.map((language) => [
                        `label-${language}`,
                        current?.labels[language],
                      ]),
                    ),
                  }}
                  submit={t('Save')}
                  fields={[
                    {
                      ...{ name: 'key', kind: 'text', label: t('Key'), required: true },
                      hint: t('Small letters, digits and underscores'),
                    },
                    ...config.languages.map((language) => ({
                      ...{ name: `label-${language}`, kind: 'text' as const, required: true },
                      label: t('Name ({language})', { language }),
                    })),
                    {
                      ...{ name: 'agentHint', kind: 'long' },
                      label: t('What the agent should ask or know'),
                    },
                    {
                      ...{ name: 'sensitive', kind: 'checkbox', label: t('Sensitive') },
                      hint: t('The agent never answers these tickets alone.'),
                    },
                    { name: 'position', kind: 'number', min: 0, label: t('Position') },
                    { name: 'active', kind: 'checkbox', label: t('On') },
                  ]}
                  onSave={async (values) => {
                    const labels = Object.fromEntries(
                      config.languages.map((language) => [
                        language,
                        String(values[`label-${language}`]),
                      ]),
                    );
                    const body: Schemas['CategoryInput'] = {
                      key: String(values['key']),
                      labels,
                      agentHint: values['agentHint'] as string | null,
                      sensitive: values['sensitive'] === true,
                      position: Number(values['position']),
                      active: values['active'] === true,
                    };
                    if (current) {
                      await client.call('updateCategory', { path: { id: current.id }, body });
                    } else {
                      await client.call('createCategory', { body });
                    }
                    setEditing(null);
                    categories.reload();
                  }}
                />
              </Dialog>
            )}
          </>
        )}
      </Await>
    </section>
  );
}

/** Answers the team writes once and uses often. */
export function SavedReplies(): ReactNode {
  const { client, config } = useSession();
  const { t } = useI18n();
  const replies = useLoad(() => client.call('listSavedReplies'));
  const [editing, setEditing] = useState<Schemas['SavedReply'] | 'new' | null>(null);
  return (
    <section className="panel stack">
      <div className="row">
        <h2 className="grow">{t('Saved replies')}</h2>
        <Button onClick={() => setEditing('new')}>{t('New reply')}</Button>
      </div>
      <Await state={replies}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="muted">{t('Nothing here.')}</p>
          ) : (
            <ul className="thread">
              {items.map((reply) => (
                <li key={reply.id} className="row">
                  <span className="grow">
                    <strong>{reply.title}</strong> <Badge>{reply.language}</Badge>
                  </span>
                  <Button onClick={() => setEditing(reply)}>{t('Edit')}</Button>
                  <DangerButton
                    label={t('Delete')}
                    question={t('The whole team loses it.')}
                    onRun={async () => {
                      await client.call('deleteSavedReply', { path: { id: reply.id } });
                      replies.reload();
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
          title={editing === 'new' ? t('New reply') : editing.title}
          onClose={() => setEditing(null)}
        >
          <RecordForm
            fields={[
              { name: 'title', kind: 'text', label: t('Title'), required: true },
              {
                ...{ name: 'language', kind: 'select', label: t('Language') },
                options: config.languages.map((value) => ({ value, label: value })),
              },
              {
                ...{ name: 'body', kind: 'long', label: t('Text, in Markdown'), required: true },
                hint: t('Escale fills in {marks}', {
                  marks: '{{customer_name}}, {{ticket_number}}, {{staff_name}}',
                }),
              },
            ]}
            values={editing === 'new' ? { language: config.defaultLanguage } : editing}
            submit={t('Save')}
            onSave={async (values) => {
              const body = values as Schemas['SavedReplyInput'];
              if (editing === 'new') await client.call('createSavedReply', { body });
              else await client.call('updateSavedReply', { path: { id: editing.id }, body });
              setEditing(null);
              replies.reload();
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
