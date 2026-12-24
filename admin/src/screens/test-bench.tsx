import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useI18n } from '../../../shared/src/i18n.tsx';
import {
  Badge,
  Button,
  Checkbox,
  ErrorNote,
  Note,
  Select,
  TextArea,
} from '../../../shared/src/ui.tsx';
import { CustomerPicker } from '../forms/customer-picker.tsx';
import { useAudiences } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';

/** Runs a version of a tool as somebody would, and shows each step. */
export function TestBench({ version }: { version: Schemas['ToolVersion'] }): ReactNode {
  const { client } = useSession();
  const { t } = useI18n();
  const audiences = useAudiences().filter(({ value }) => version.spec.audiences.includes(value));
  const [audience, setAudience] = useState(audiences[0]?.value ?? 'customer');
  const [customerId, setCustomerId] = useState('');
  const [args, setArgs] = useState('{}');
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<Schemas['ToolTestResult'] | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const run = useChange(async (parsed: Record<string, unknown>) => {
    setResult(
      await client.call('testTool', {
        body: {
          versionId: version.id,
          args: parsed,
          principal: { audience, ...(customerId ? { customerId } : {}) },
          confirmed,
        },
      }),
    );
  });
  const start = (): void => {
    try {
      const parsed = JSON.parse(args) as Record<string, unknown>;
      setProblem(undefined);
      void run.run(parsed);
    } catch {
      setProblem(t('This is not valid JSON'));
    }
  };
  const changesData = version.spec.risk !== 'read';
  return (
    <section className="panel stack">
      <h2>{t('Try it')}</h2>
      <div className="columns">
        <Select
          label={t('As')}
          value={audience}
          onValue={(value) => {
            setAudience(value);
            setCustomerId('');
          }}
          options={audiences}
        />
        {audience === 'customer' && <CustomerPicker value={customerId} onValue={setCustomerId} />}
      </div>
      <TextArea
        label={t('Arguments')}
        code
        value={args}
        error={problem}
        onText={setArgs}
        hint={`${t('Expected:')} ${Object.keys((version.spec.inputSchema['properties'] as object | undefined) ?? {}).join(', ')}`}
      />
      {changesData && (
        <>
          <Note kind="warning">
            {t('Once confirmed, this test runs for real in your app. Use a test account.')}
          </Note>
          <Checkbox label={t('Confirm the action')} checked={confirmed} onValue={setConfirmed} />
        </>
      )}
      <ErrorNote error={run.error} />
      <Button icon="test" busy={run.busy} onClick={start}>
        {t('Run it')}
      </Button>
      {result && (
        <div className="stack" role="status">
          <p>
            <Badge kind={result.outcome === 'ok' ? 'good' : 'warning'}>{result.outcome}</Badge>{' '}
            {result.refusedBy && t('refused by: {step}', { step: result.refusedBy })}{' '}
            {result.reason}
          </p>
          {(
            [
              [t('Request to your app'), result.request],
              [t('Answer of your app'), result.response],
              [t('What the model sees'), result.output],
            ] as const
          ).map(
            ([label, value]) =>
              value != null && (
                <div key={label}>
                  <h3>{label}</h3>
                  <pre tabIndex={0}>{JSON.stringify(value, null, 2)}</pre>
                </div>
              ),
          )}
        </div>
      )}
    </section>
  );
}
