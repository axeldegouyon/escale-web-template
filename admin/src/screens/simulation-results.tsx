import type { Schemas } from '@escale/sdk';
import type { ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Badge } from '../../../shared/src/ui.tsx';
import { useSession } from '../session.tsx';

/** What each case gave, with the whole conversation. */
export function SimulationResults(props: { results: Schemas['SimulationResult'][] }): ReactNode {
  const { results } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const cases = useLoad(() => client.call('listSimulations'));
  if (results.length === 0) {
    return (
      <p className="muted">
        {t('Not run on this version yet.')} <a href="#/simulations">{t('See the cases')}</a>
      </p>
    );
  }
  const passed = results.filter((result) => result.passed).length;
  return (
    <div className="stack">
      <p>{t('{passed} of {total} pass', { passed, total: results.length })}</p>
      {results.map(({ id, caseId, passed: ok, trace }) => (
        <details key={id}>
          <summary>
            <Badge kind={ok ? 'good' : 'bad'}>{ok ? t('Passes') : t('Fails')}</Badge>{' '}
            {cases.data?.items.find((item) => item.id === caseId)?.case.name ?? '…'}
          </summary>
          {trace.problems.map((problem) => (
            <p key={problem} className="field-error">
              {problem}
            </p>
          ))}
          <ol className="thread">
            {trace.messages.map((message, index) => (
              <li key={index} className="post">
                <strong>{message.author === 'user' ? t('Person') : t('Agent')}</strong>
                <p>{message.text}</p>
              </li>
            ))}
          </ol>
          <p className="muted">
            {trace.calls
              .map(
                (call) => `${call.tool}: ${call.outcome}${call.reason ? ` (${call.reason})` : ''}`,
              )
              .join(' · ')}
          </p>
        </details>
      ))}
    </div>
  );
}
