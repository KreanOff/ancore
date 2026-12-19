import { t } from '../shared/i18n';
import type { CSSProperties } from 'react';
import { Icon } from '../shared/Icon';
import { TaskPriority } from '../shared/TaskPriority';
import { dayLabel, parseDay } from '../spaces/timeline';
import type { GadgetCount, Gadget as GadgetData } from './types';

function CountBreakdown({
  entries,
  variant,
  unit,
}: {
  entries?: GadgetCount[];
  variant?: 'priority' | 'status';
  unit?: string;
}) {
  return (
    <dl className="dashboard-overview-statuses">
      {entries?.map((entry) => (
        <div key={entry.key}>
          <dt className={variant ? undefined : 'pulpit-gadget-metric-label'}>
            {variant === 'priority' ? (
              <span aria-hidden="true">
                <TaskPriority value={entry.key} label={entry.label} />
              </span>
            ) : variant === 'status' ? (
              <span className={`status-indicator status-${entry.key}`} aria-hidden="true" />
            ) : null}
            {entry.label}
            {entry.detail ? <small>{entry.detail}</small> : null}
          </dt>
          <dd>
            {entry.count}
            {unit ? ` ${unit}` : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function EmptyContent({ children }: { children: string }) {
  return <p className="pulpit-gadget-empty pulpit-gadget-empty-state">{children}</p>;
}

function TaskList({ data }: { data: GadgetData }) {
  if (!data.items?.length) {
    return (
      <EmptyContent>
        {data.empty ??
          (data.kind === 'overdue'
            ? t('Brak zaległych zadań.')
            : t('Brak zadań z terminem w ciągu najbliższych 7 dni.'))}
      </EmptyContent>
    );
  }

  return (
    <ul className="pulpit-gadget-tasks">
      {data.items.map((task) => {
        const day = parseDay(task.due);
        return (
          <li key={`${task.url}:${task.key}`}>
            <a href={task.url}>
              <span className="pulpit-gadget-task-copy">
                <span className="pulpit-gadget-task-title" title={task.title}>
                  {task.title}
                </span>
                <span className="pulpit-gadget-task-meta">
                  {task.key} · {task.space}
                </span>
                {task.detail ? (
                  <span className="pulpit-gadget-task-meta" title={task.detail}>
                    {task.detail}
                  </span>
                ) : null}
              </span>
              {task.due ? (
                <time dateTime={task.due}>{day === null ? task.due : dayLabel(day)}</time>
              ) : null}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const activitySeries = [
  { field: 'created', label: t('Utworzone') },
  { field: 'closed', label: t('Zamknięte') },
] as const;

function WeeklyActivity({ data }: { data: GadgetData }) {
  const rows = data.series ?? [];
  const maximum = rows.reduce((largest, row) => Math.max(largest, row.created, row.closed), 0);
  if (!maximum) return <EmptyContent>{data.empty ?? t('Brak aktywności.')}</EmptyContent>;

  return (
    <div className="pulpit-gadget-series">
      <div className="pulpit-gadget-series-legend" aria-hidden="true">
        {activitySeries.map(({ field, label }) => (
          <span key={field}>{label}</span>
        ))}
      </div>
      <ul className="pulpit-gadget-series-list">
        {rows.map((row) => (
          <li key={row.key}>
            <time dateTime={row.key}>{row.label}</time>
            {activitySeries.map(({ field, label }) => (
              <span className="pulpit-gadget-series-value" key={field}>
                <span className="u-sr-only">{label}: </span>
                <progress
                  className="pulpit-gadget-series-bar"
                  aria-hidden="true"
                  value={row[field]}
                  max={maximum}
                />
                {row[field]}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GadgetContent({ data }: { data: GadgetData }) {
  switch (data.kind) {
    case 'upcoming':
    case 'overdue':
      return <TaskList data={data} />;
    case 'priorities':
      return <CountBreakdown entries={data.priorities} variant="priority" />;
    case 'progress': {
      const percent = data.percent ?? 0;
      return (
        <>
          <div className="pulpit-gadget-progress">
            <div className="pulpit-gadget-progress-total">
              <strong>
                {percent}
                <span>%</span>
              </strong>
              <span>
                {t('Zamknięte: {closed} z {total}', {
                  closed: data.closed_count,
                  total: data.count,
                })}
              </span>
            </div>
            <div
              className="pulpit-gadget-progress-track"
              style={{ '--pulpit-progress': `${percent}%` } as CSSProperties}
            >
              <progress
                className="u-sr-only"
                max={100}
                value={percent}
                aria-label={t('Odsetek zamkniętych zadań')}
              >
                {percent}%
              </progress>
              <span aria-hidden="true" />
            </div>
          </div>
          <CountBreakdown entries={data.statuses} variant="status" />
        </>
      );
    }
  }
  if (data.items) return <TaskList data={data} />;
  if (data.series) return <WeeklyActivity data={data} />;
  if (data.metrics?.length) return <CountBreakdown entries={data.metrics} unit={data.unit} />;
  return data.empty ? <EmptyContent>{data.empty}</EmptyContent> : null;
}

export default function Gadget({ data, preview = false }: { data: GadgetData; preview?: boolean }) {
  return (
    <article
      className={`pulpit-gadget pulpit-gadget--${data.kind}`}
      data-gadget-id={data.id || undefined}
    >
      <header className="pulpit-gadget-header">
        <span className="pulpit-gadget-icon" aria-hidden="true">
          <Icon name={data.icon} />
        </span>
        <h2>{data.label}</h2>
      </header>
      <div className="pulpit-gadget-body">
        {preview ? (
          <div className="pulpit-gadget-empty-state">
            <Icon name={data.icon} className="pulpit-gadget-empty-icon" />
            <p className="pulpit-gadget-empty">{t('Dane pojawią się po zapisaniu układu.')}</p>
          </div>
        ) : data.unavailable ? (
          <div className="pulpit-gadget-empty-state">
            <Icon name="lock" className="pulpit-gadget-empty-icon" />
            <p className="pulpit-gadget-empty">
              {t('Nie masz dostępu do źródła danych tego gadżetu.')}
            </p>
          </div>
        ) : (
          <>
            <p className="pulpit-gadget-caption">{data.caption}</p>
            <GadgetContent data={data} />
          </>
        )}
      </div>
    </article>
  );
}
