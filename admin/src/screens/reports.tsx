import type { Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useLoad } from '../../../shared/src/hooks.ts';
import { useI18n } from '../../../shared/src/i18n.tsx';
import { navigate } from '../../../shared/src/router.ts';
import {
  Await,
  Badge,
  Button,
  Dialog,
  ErrorNote,
  Select,
  TextField,
} from '../../../shared/src/ui.tsx';
import { ColumnChart, Figure, Share } from '../charts.tsx';
import { RecordForm } from '../forms/record-form.tsx';
import type { ScreenProps } from '../layout.tsx';
import { Tabs, useNames } from '../parts.tsx';
import { useChange, useSession } from '../session.tsx';

const DAY = 86_400_000;
const PERIOD_DAYS = 30;

interface Period {
  from: string;
  to: string;
}

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** How well the agents help, what people ask about, and what it costs. */
export default function Reports({ parts, query }: ScreenProps): ReactNode {
  const { t } = useI18n();
  const [tab = 'overview'] = parts;
  const period = {
    from: query.get('from') ?? isoDay(Date.now() - (PERIOD_DAYS - 1) * DAY),
    to: query.get('to') ?? isoDay(Date.now()),
  };
  const search = `?from=${period.from}&to=${period.to}`;
  const base = tab === 'overview' ? '/reports' : `/reports/${tab}`;
  const Part = tab === 'topics' ? Topics : tab === 'usage' ? Usage : Overview;
  return (
    <div className="stack">
      <h1>{t('Reports')}</h1>
      <Tabs
        label={t('Reports')}
        current={tab}
        tabs={[
          { key: 'overview', path: `/reports${search}`, label: t('Results') },
          { key: 'topics', path: `/reports/topics${search}`, label: t('Topics') },
          { key: 'usage', path: `/reports/usage${search}`, label: t('Cost') },
        ]}
      />
      <div className="row end">
        {(['from', 'to'] as const).map((side) => (
          <TextField
            key={side}
            label={side === 'from' ? t('From') : t('To')}
            type="date"
            required
            value={period[side]}
            onText={(day) =>
              day &&
              navigate(`${base}?${new URLSearchParams({ ...period, [side]: day }).toString()}`)
            }
          />
        ))}
      </div>
      <Part key={search} period={period} />
    </div>
  );
}

function Overview({ period }: { period: Period }): ReactNode {
  const { client } = useSession();
  const { t, number, percent, duration } = useI18n();
  const report = useLoad(() => client.call('getReport', { query: { ...period } }));
  const time = (seconds: number | null): string => (seconds === null ? '–' : duration(seconds));
  const opinion = ({ helpful, notHelpful }: Schemas['Opinions']): string =>
    helpful + notHelpful === 0 ? '–' : percent(helpful / (helpful + notHelpful));
  const votes = ({ helpful, notHelpful }: Schemas['Opinions']): string =>
    t('Opinions: {n}', { n: number(helpful + notHelpful) });
  return (
    <Await state={report}>
      {(data) => {
        const { overall } = data;
        return (
          <>
            <div className="figures">
              <Figure
                label={t('Solved by the agent')}
                value={overall.resolutionRate === null ? '–' : percent(overall.resolutionRate)}
                detail={t('confirmed by the person, of {n} conversations', {
                  n: number(overall.started),
                })}
              />
              <Figure
                label={t('Handed over')}
                value={overall.handoverRate === null ? '–' : percent(overall.handoverRate)}
                detail={t('{n} without an answer from the person', {
                  n: number(overall.unconfirmed),
                })}
              />
              <Figure
                label={t('New tickets')}
                value={number(data.ticketsCreated)}
                detail={t('{n} opened again', { n: number(data.ticketsReopened) })}
              />
              <Figure
                label={t('Useful answers')}
                value={opinion(data.ratings.answers)}
                detail={votes(data.ratings.answers)}
              />
              <Figure
                label={t('Happy with the ticket')}
                value={opinion(data.ratings.tickets)}
                detail={votes(data.ratings.tickets)}
              />
            </div>
            <Rates title={t('By kind of person')} rows={data.byProfile} />
            <Rates title={t('By procedure')} rows={data.byProcedure} />
            <Figures
              title={t('Actions')}
              head={[
                t('Tool'),
                t('Proposed'),
                t('Confirmed'),
                t('Done'),
                t('Refused'),
                t('Failed'),
              ]}
              rows={data.actions.map((row) => [
                row.tool,
                ...[row.proposed, row.confirmed, row.executed, row.rejected, row.failed].map(
                  (value) => number(value),
                ),
              ])}
            />
            <Figures
              title={t('Times of the tickets')}
              head={[
                t('Category'),
                t('Solved by'),
                t('Tickets'),
                t('First answer, median'),
                t('First answer, 9 in 10'),
                t('Solved, median'),
                t('Solved, 9 in 10'),
              ]}
              rows={data.ticketTimes.map((row) => [
                row.category,
                row.solvedBy ?? '–',
                number(row.tickets),
                time(row.firstResponseMedian),
                time(row.firstResponseP90),
                time(row.resolutionMedian),
                time(row.resolutionP90),
              ])}
            />
          </>
        );
      }}
    </Await>
  );
}

function Rates(props: { title: string; rows: Schemas['Resolution'][] }): ReactNode {
  const { t, number } = useI18n();
  const { audience } = useNames();
  return (
    <Figures
      title={props.title}
      head={[t('Name'), t('Conversations'), t('Solved by the agent'), t('Handed over')]}
      rows={props.rows.map((row) => [
        (audience as Record<string, string>)[row.name] ?? row.name,
        number(row.started),
        <Share key="solved" value={row.resolutionRate} />,
        <Share key="handed" value={row.handoverRate} />,
      ])}
    />
  );
}

/** A table of figures, or a line that says there are none. */
function Figures(props: { title: string; head: string[]; rows: ReactNode[][] }): ReactNode {
  const { t } = useI18n();
  return (
    <section className="panel stack">
      <h2>{props.title}</h2>
      {props.rows.length === 0 ? (
        <p className="muted">{t('Nothing in this period.')}</p>
      ) : (
        <div className="table-scroll" tabIndex={0}>
          <table className="numbers">
            <thead>
              <tr>
                {props.head.map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {props.rows.map(([name, ...cells], index) => (
                <tr key={index}>
                  <th scope="row">{name}</th>
                  {cells.map((cell, position) => (
                    <td key={position}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Topics({ period }: { period: Period }): ReactNode {
  const { client } = useSession();
  const { t, number } = useI18n();
  const figures = useLoad(() => client.call('getTopicFigures', { query: { ...period } }));
  const topics = useLoad(() => client.call('listTopics'));
  const [editing, setEditing] = useState<Schemas['Topic'] | 'new' | null>(null);
  const reload = (): void => {
    setEditing(null);
    topics.reload();
    figures.reload();
  };
  const accept = useChange(async (id: string, status: 'active' | 'dropped') => {
    await client.call('updateTopic', { path: { id }, body: { status } });
    reload();
  });
  return (
    <>
      <Await state={figures}>
        {({ items }) => (
          <Figures
            title={t('What people ask about')}
            head={[
              t('Topic'),
              t('Conversations'),
              t('Solved by the agent'),
              t('Handed over'),
              t('Tickets'),
            ]}
            rows={items.map((row) => [
              row.topicId ? (
                <a key="name" href={`#/inbox?tab=all&topicId=${row.topicId}`}>
                  {row.name}
                </a>
              ) : (
                row.name
              ),
              number(row.started),
              <Share key="solved" value={row.resolutionRate} />,
              <Share key="handed" value={row.handoverRate} />,
              row.samples.map((sample) => (
                <span key={sample.id}>
                  <a href={`#/tickets/${sample.id}`} title={sample.subject ?? ''}>
                    {sample.label}
                  </a>{' '}
                </span>
              )),
            ])}
          />
        )}
      </Await>
      <section className="panel stack">
        <div className="row">
          <h2 className="grow">{t('Topics')}</h2>
          <Button onClick={() => setEditing('new')}>{t('New topic')}</Button>
        </div>
        <ErrorNote error={accept.error} />
        <Await state={topics}>
          {({ items }) => (
            <ul className="thread">
              {items
                .filter(({ status }) => status === 'active' || status === 'suggested')
                .map((topic) => (
                  <li key={topic.id} className="row">
                    <span className="grow">
                      <strong>{topic.name}</strong>{' '}
                      <span className="muted">{topic.description}</span>
                    </span>
                    {topic.status === 'suggested' && (
                      <>
                        <Badge kind="accent">{t('Suggested')}</Badge>
                        <Button
                          disabled={accept.busy}
                          onClick={() => void accept.run(topic.id, 'active')}
                        >
                          {t('Accept')}
                        </Button>
                      </>
                    )}
                    <Button
                      disabled={accept.busy}
                      onClick={() => void accept.run(topic.id, 'dropped')}
                    >
                      {t('Drop it')}
                    </Button>
                    <Button onClick={() => setEditing(topic)}>{t('Edit')}</Button>
                  </li>
                ))}
            </ul>
          )}
        </Await>
      </section>
      {editing && (
        <Dialog
          title={editing === 'new' ? t('New topic') : editing.name}
          onClose={() => setEditing(null)}
        >
          <div className="stack">
            <RecordForm
              fields={[
                { name: 'name', kind: 'text', label: t('Name'), required: true },
                { name: 'description', kind: 'long', label: t('Description') },
              ]}
              values={editing === 'new' ? {} : editing}
              submit={t('Save')}
              onSave={async (values) => {
                const body = values as { name: string; description: string | null };
                if (editing === 'new') await client.call('createTopic', { body });
                else await client.call('updateTopic', { path: { id: editing.id }, body });
                reload();
              }}
            />
            {editing !== 'new' && (
              <MergeTopic topic={editing} topics={topics.data?.items ?? []} onDone={reload} />
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

function MergeTopic(props: {
  topic: Schemas['Topic'];
  topics: Schemas['Topic'][];
  onDone: () => void;
}): ReactNode {
  const { topic, topics, onDone } = props;
  const { client } = useSession();
  const { t } = useI18n();
  const [intoId, setIntoId] = useState('');
  const merge = useChange(async () => {
    await client.call('mergeTopic', { path: { id: topic.id }, body: { intoId } });
    onDone();
  });
  return (
    <div className="stack">
      <Select
        label={t('Merge into another topic')}
        value={intoId}
        onValue={setIntoId}
        options={[
          { value: '', label: t('Choose…') },
          ...topics
            .filter(({ id, status }) => id !== topic.id && status === 'active')
            .map(({ id, name }) => ({ value: id, label: name })),
        ]}
      />
      <ErrorNote error={merge.error} />
      <Button busy={merge.busy} disabled={intoId === ''} onClick={() => void merge.run()}>
        {t('Merge')}
      </Button>
    </div>
  );
}

const MICROS = 1_000_000;

function Usage({ period }: { period: Period }): ReactNode {
  const { client } = useSession();
  const { t, number, day: formatDay } = useI18n();
  const usage = useLoad(() => client.call('getUsage', { query: { ...period } }));
  const cost = (micros: number): string => number(micros / MICROS, micros < MICROS ? 4 : 2);
  return (
    <Await state={usage}>
      {({ items }) => {
        const sum = (rows: Schemas['UsageRow'][], of: (row: Schemas['UsageRow']) => number) =>
          rows.reduce((total, row) => total + of(row), 0);
        const days: string[] = [];
        for (let at = Date.parse(period.from); at <= Date.parse(period.to); at += DAY) {
          days.push(isoDay(at));
        }
        const byDay = Map.groupBy(items, (row) => row.day.slice(0, 10));
        const byModel = Map.groupBy(items, (row) => `${row.task} · ${row.provider} · ${row.model}`);
        return (
          <>
            <div className="figures">
              <Figure
                label={t('Cost')}
                value={cost(sum(items, (row) => row.costMicros))}
                detail={t('in the currency of the prices you gave')}
              />
              <Figure
                label={t('Calls of models')}
                value={number(sum(items, (row) => row.calls))}
                detail={t('{n} failed', { n: number(sum(items, (row) => row.failedCalls)) })}
              />
              <Figure
                label={t('Tokens')}
                value={number(sum(items, (row) => row.inputTokens + row.outputTokens))}
              />
            </div>
            {items.some((row) => row.costMicros > 0) && (
              <ColumnChart
                title={t('Cost by day')}
                format={cost}
                points={days.map((day) => ({
                  label: formatDay(day),
                  value: sum(byDay.get(day) ?? [], (row) => row.costMicros),
                }))}
              />
            )}
            <Figures
              title={t('By task and model')}
              head={[
                t('Model'),
                t('Calls'),
                t('Failed'),
                t('Tokens read'),
                t('Tokens written'),
                t('Cost'),
              ]}
              rows={[...byModel].map(([name, rows]) => [
                name,
                number(sum(rows, (row) => row.calls)),
                number(sum(rows, (row) => row.failedCalls)),
                number(sum(rows, (row) => row.inputTokens)),
                number(sum(rows, (row) => row.outputTokens)),
                cost(sum(rows, (row) => row.costMicros)),
              ])}
            />
          </>
        );
      }}
    </Await>
  );
}
