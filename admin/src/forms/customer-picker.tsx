import type { ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Select } from '../../../shared/src/ui.tsx';
import { useSession } from '../session.tsx';

/** Chooses a customer among the last ones Escale has seen. */
export function CustomerPicker(props: { value: string; onValue: (id: string) => void }): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const customers = useLoad(() => client.call('listCustomers', { query: { limit: 100 } }));
  return (
    <Select
      label={t('Customer')}
      hint={t('Customers show here once they have signed in.')}
      value={props.value}
      onValue={props.onValue}
      options={[
        { value: '', label: t('Choose…') },
        ...(customers.data?.items ?? []).map(({ id, name, email, externalId }) => ({
          value: id,
          label: name ?? email ?? externalId,
        })),
      ]}
    />
  );
}
