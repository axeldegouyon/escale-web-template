import { useState, type ReactNode } from 'react';
import { useI18n } from '../../shared/src/i18n.tsx';

/** One number with its name. */
export function Figure(props: { label: string; value: string; detail?: string }): ReactNode {
  return (
    <div className="panel figure">
      <span className="muted">{props.label}</span>
      <strong>{props.value}</strong>
      {props.detail && <span className="muted small">{props.detail}</span>}
    </div>
  );
}

const WIDTH = 720;
const HEIGHT = 200;
const LEFT = 64;
const BOTTOM = 24;
const TOP = 12;
const RADIUS = 4;
const BAR_MAX = 24;
const GAP = 2;

/** Rounds the top of a scale up to a clean number. */
function niceTop(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

/** Draws a column with a round top and a square foot. */
function column(x: number, y: number, width: number, foot: number): string {
  const r = Math.min(RADIUS, width / 2, foot - y);
  return `M${x},${foot}V${y + r}q0,${-r} ${r},${-r}h${width - 2 * r}q${r},0 ${r},${r}V${foot}Z`;
}

export interface Point {
  label: string;
  value: number;
}

/** Columns of one series along the days, with the same figures in a table. */
export function ColumnChart(props: {
  title: string;
  points: readonly Point[];
  format: (value: number) => string;
}): ReactNode {
  const { title, points, format } = props;
  const { t } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const top = niceTop(Math.max(...points.map((point) => point.value), 0));
  const foot = HEIGHT - BOTTOM;
  const slot = (WIDTH - LEFT) / Math.max(points.length, 1);
  const width = Math.min(BAR_MAX, Math.max(1, slot - GAP));
  const yOf = (value: number): number => foot - (value / top) * (foot - TOP);
  const shown = active === null ? undefined : points[active];
  const labelEvery = Math.ceil(points.length / 8);
  return (
    <figure className="panel stack chart">
      <figcaption>
        <h2>{title}</h2>
        <p className="muted" aria-live="polite">
          {shown ? `${shown.label}: ${format(shown.value)}` : t('Point at a column to read it')}
        </p>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={title}
        onPointerLeave={() => setActive(null)}
      >
        {[0, 0.5, 1].map((part) => (
          <g key={part}>
            <line
              className={part === 0 ? 'axis' : 'grid'}
              x1={LEFT}
              x2={WIDTH}
              y1={yOf(top * part)}
              y2={yOf(top * part)}
            />
            <text x={LEFT - 8} y={yOf(top * part) + 4} textAnchor="end">
              {format(top * part)}
            </text>
          </g>
        ))}
        {points.map((point, index) => {
          const x = LEFT + index * slot;
          return (
            <g key={point.label}>
              {point.value > 0 && (
                <path
                  className={active !== null && active !== index ? 'bar dimmed' : 'bar'}
                  d={column(x + (slot - width) / 2, yOf(point.value), width, foot)}
                />
              )}
              {index % labelEvery === 0 && (
                <text x={x + slot / 2} y={HEIGHT - 6} textAnchor="middle">
                  {point.label}
                </text>
              )}
              <rect
                className="hit"
                x={x}
                y={0}
                width={slot}
                height={foot}
                onPointerEnter={() => setActive(index)}
                onPointerDown={() => setActive(index)}
              />
            </g>
          );
        })}
      </svg>
      <details>
        <summary>{t('Show the figures')}</summary>
        <div className="table-scroll" tabIndex={0}>
          <table>
            <tbody>
              {points.map((point) => (
                <tr key={point.label}>
                  <th scope="row">{point.label}</th>
                  <td>{format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** A share of a whole as a thin bar beside its number, for a cell of a table. */
export function Share({ value }: { value: number | null }): ReactNode {
  const { percent } = useI18n();
  if (value === null) return <span className="muted">–</span>;
  return (
    <span className="share">
      <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
        <rect className="track" width="100" height="8" />
        <rect className="bar" width={value * 100} height="8" />
      </svg>
      {percent(value)}
    </span>
  );
}
