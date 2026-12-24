import type { EscaleClient, Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useAnalytics } from '../../shared/src/analytics/context.ts';
import { FilePicker } from '../../shared/src/chat/chat-view.tsx';
import { useAction } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { navigate } from '../../shared/src/router.ts';
import { Button, ErrorNote, Select, TextArea, TextField } from '../../shared/src/ui.tsx';

/** Opens a ticket without the agent. */
export function NewTicket(props: {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
}): ReactNode {
  const { client, config } = props;
  const { t, pick } = useI18n();
  const analytics = useAnalytics();
  const [category, setCategory] = useState(config.categories[0]?.key ?? 'other');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<Schemas['Attachment'][]>([]);
  const upload = useAction(async (list: File[]) => {
    for (const file of list) {
      const added = await client.call('uploadAttachment', { file, fileName: file.name });
      setFiles((items) => [...items, added]);
    }
  });
  const create = useAction(async () => {
    const attachmentIds = files.map((file) => file.id);
    const body = { category, subject, description, attachmentIds };
    const ticket = await client.call('createTicket', { body });
    analytics.event('ticket_created');
    navigate(`/tickets/${ticket.id}`);
  });
  return (
    <form
      className="page stack"
      onSubmit={(event) => {
        event.preventDefault();
        void create.run();
      }}
    >
      <h1>{t('Write to the team')}</h1>
      <Select
        label={t('About')}
        value={category}
        onValue={setCategory}
        options={config.categories.map(({ key, label }) => ({
          value: key,
          label: pick(label, key),
        }))}
      />
      <TextField
        label={t('Subject')}
        required
        maxLength={200}
        value={subject}
        onText={setSubject}
      />
      <TextArea
        label={t('What happens?')}
        required
        rows={7}
        maxLength={10_000}
        value={description}
        onText={setDescription}
      />
      <div>
        <FilePicker
          files={config.attachments}
          busy={upload.busy}
          onFiles={(list) => void upload.run(list)}
        />
        {files.map((file) => (
          <p key={file.id} className="file">
            {file.fileName}
          </p>
        ))}
      </div>
      <ErrorNote error={upload.error ?? create.error} />
      <Button kind="primary" type="submit" busy={create.busy} disabled={upload.busy}>
        {t('Send')}
      </Button>
    </form>
  );
}
