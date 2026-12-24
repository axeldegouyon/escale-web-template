import type { Schemas } from '@escale/sdk';
import type { ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { Badge } from '../../../shared/src/ui.tsx';

const OUTCOMES = {
  succeeded: 'good',
  refused: 'warning',
  pending: 'accent',
  failed: 'bad',
} as const;

/** What one run of an agent did, call by call. */
export function RunTrace({ run }: { run: Schemas['AgentRun'] }): ReactNode {
  const { t, date, number } = useI18n();
  return (
    <div className="stack small">
      <p className="muted">
        {date(run.startedAt)} · {run.model ?? '–'} · {run.status.replaceAll('_', ' ')} ·{' '}
        {t('{n} tokens', { n: number(run.inputTokens + run.outputTokens) })}
        {run.errorCode && ` · ${run.errorCode}`}
      </p>
      {run.calls.map((call) => (
        <CallTrace key={call.id} call={call} />
      ))}
    </div>
  );
}

/** One call of a tool, with its arguments as the audit trail keeps them. */
export function CallTrace({ call }: { call: Schemas['ToolCall'] }): ReactNode {
  const { t, number } = useI18n();
  return (
    <details>
      <summary>
        {call.tool} <Badge kind={OUTCOMES[call.outcome]}>{call.outcome}</Badge>
      </summary>
      <p className="muted">
        {t('Version {n}', { n: call.toolVersion })} · {t('{n} ms', { n: number(call.durationMs) })}
        {call.refusedBy && ` · ${t('refused by: {step}', { step: call.refusedBy })}`}
        {call.hostStatus !== null && ` · HTTP ${call.hostStatus}`}
      </p>
      <pre tabIndex={0}>{JSON.stringify(call.arguments, null, 2)}</pre>
    </details>
  );
}
