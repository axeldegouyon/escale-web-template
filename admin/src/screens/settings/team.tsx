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
  Select,
} from '../../../../shared/src/ui.tsx';
import { RecordForm } from '../../forms/record-form.tsx';
import { SecretDialog, useNames } from '../../parts.tsx';
import { useChange, useSession } from '../../session.tsx';

type Link = Schemas['OneTimeLink'];

/** The people who may open the admin app. */
export function Team(): ReactNode {
  const { client, me, config } = useSession();
  const { t, date } = useI18n();
  const { role: roles } = useNames();
  const staff = useLoad(() => client.call('listStaff'));
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<Link | null>(null);
  const update = useChange(
    async (id: string, body: { role?: Schemas['Role']; active?: boolean }) => {
      await client.call('updateStaff', { path: { id }, body });
      staff.reload();
    },
  );
  const invite = useChange(async (id: string) => {
    setLink(await client.call('inviteStaff', { path: { id } }));
  });
  const options = (['admin', 'support'] as const).map((value) => ({ value, label: roles[value] }));
  return (
    <section className="panel stack">
      <div className="row">
        <h2 className="grow">{t('Team')}</h2>
        <Button onClick={() => setAdding(true)}>{t('Invite somebody')}</Button>
      </div>
      <ErrorNote error={update.error ?? invite.error} />
      <Await state={staff}>
        {({ items }) => (
          <ul className="thread">
            {items.map((member) => (
              <li key={member.id} className="row end">
                <span className="grow">
                  <strong>{member.name}</strong>{' '}
                  {member.invited && <Badge kind="accent">{t('Invited')}</Badge>}{' '}
                  {member.totpEnabled && <Badge kind="good">{t('Two-factor login')}</Badge>}
                  <br />
                  <span className="muted small">
                    {member.email} ·{' '}
                    {member.lastLoginAt
                      ? t('last seen on {date}', { date: date(member.lastLoginAt) })
                      : t('never signed in')}
                  </span>
                </span>
                <Select
                  label={t('Role')}
                  value={member.role}
                  disabled={update.busy || member.id === me.id}
                  options={options}
                  onValue={(role) => void update.run(member.id, { role })}
                />
                <Checkbox
                  label={t('Active')}
                  checked={member.active}
                  disabled={update.busy || member.id === me.id}
                  onValue={(active) => void update.run(member.id, { active })}
                />
                {member.id !== me.id && (
                  <Button disabled={invite.busy} onClick={() => void invite.run(member.id)}>
                    {member.invited ? t('New invitation') : t('New password')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Await>
      {adding && (
        <Dialog title={t('Invite somebody')} onClose={() => setAdding(false)}>
          <RecordForm
            fields={[
              { name: 'name', kind: 'text', label: t('Name'), required: true },
              { name: 'email', kind: 'email', label: t('Email'), required: true },
              { name: 'role', kind: 'select', label: t('Role'), options },
              {
                ...{ name: 'language', kind: 'select', label: t('Language') },
                options: config.languages.map((value) => ({ value, label: value })),
              },
            ]}
            values={{ role: 'support', language: config.defaultLanguage }}
            submit={t('Invite')}
            onSave={async (values) => {
              const body = values as {
                name: string;
                email: string;
                role: Schemas['Role'];
                language: string;
              };
              const { invitation } = await client.call('createStaff', { body });
              setAdding(false);
              setLink(invitation);
              staff.reload();
            }}
          />
        </Dialog>
      )}
      {link && (
        <SecretDialog
          title={t('Link to give to this person')}
          secret={link.url ?? link.token}
          onClose={() => setLink(null)}
        />
      )}
    </section>
  );
}
