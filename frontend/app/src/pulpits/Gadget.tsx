import type { CSSProperties } from 'react';
import { Icon } from '../shared/Icon';
import { TaskPriority } from '../shared/TaskPriority';
import { dayLabel, parseDay } from '../spaces/timeline';
import type { GadgetCount, Gadget as GadgetData } from './types';

function CountBreakdown({
  entries,
  byPriority = false,
}: {
  entries?: GadgetCount[];
  byPriority?: boolean;
}) {
  return (
    <dl className="dashboard-overview-statuses">
      {entries?.map((entry) => (
        <div key={entry.key}>
          <dt>
            {byPriority ? (
              <span aria-hidden="true">
                <TaskPriority value={entry.key} label={entry.label} />
              </span>
            ) : (
              <span className={`status-indicator status-${entry.key}`} aria-hidden="true" />
            )}
            {entry.label}
          </dt>
          <dd>{entry.count}</dd>
        </div>
      ))}
    </dl>
  );
}

function TaskDeadlines({ data }: { data: GadgetData }) {
  if (!data.items?.length) {
    return (
      <p className="pulpit-gadget-empty pulpit-gadget-empty-state">
        {data.kind === 'overdue'
          ? 'Brak zaległych zadań.'
          : 'Brak zadań z terminem w ciągu najbliższych 7 dni.'}
      </p>
    );
  }

  return (
    <ul className="pulpit-gadget-tasks">
      {data.items.map((task) => {
        const day = parseDay(task.due);
        return (
          <li key={task.url}>
            <a href={task.url}>
              <span className="pulpit-gadget-task-copy">
                <span className="pulpit-gadget-task-title" title={task.title}>
                  {task.title}
                </span>
                <span className="pulpit-gadget-task-meta">
                  {task.key} · {task.space}
                </span>
              </span>
              <time dateTime={task.due}>{day === null ? task.due : dayLabel(day)}</time>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function GadgetContent({ data }: { data: GadgetData }) {
  switch (data.kind) {
    case 'upcoming':
    case 'overdue':
      return <TaskDeadlines data={data} />;
    case 'priorities':
      return <CountBreakdown entries={data.priorities} byPriority />;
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
                Zamknięte: {data.closed_count} z {data.count}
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
                aria-label="Odsetek zamkniętych zadań"
              >
                {percent}%
              </progress>
              <span aria-hidden="true" />
            </div>
          </div>
          <CountBreakdown entries={data.statuses} />
        </>
      );
    }
  }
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
            <p className="pulpit-gadget-empty">Dane pojawią się po zapisaniu układu.</p>
          </div>
        ) : data.unavailable ? (
          <div className="pulpit-gadget-empty-state">
            <Icon name="lock" className="pulpit-gadget-empty-icon" />
            <p className="pulpit-gadget-empty">Nie masz dostępu do źródła danych tego gadżetu.</p>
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
