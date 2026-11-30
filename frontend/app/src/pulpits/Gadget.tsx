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
  return (
    <div className="pulpit-gadget-body">
      <p className="dashboard-overview-caption">{data.caption}</p>
      {data.items?.length ? (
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
      ) : (
        <p className="pulpit-gadget-empty">
          {data.kind === 'overdue'
            ? 'Brak zaległych zadań.'
            : 'Brak zadań z terminem w ciągu najbliższych 7 dni.'}
        </p>
      )}
    </div>
  );
}

function GadgetContent({ data }: { data: GadgetData }) {
  switch (data.kind) {
    case 'upcoming':
    case 'overdue':
      return <TaskDeadlines data={data} />;
    case 'priorities':
      return (
        <div className="pulpit-gadget-body">
          <p className="dashboard-overview-caption">{data.caption}</p>
          <CountBreakdown entries={data.priorities} byPriority />
        </div>
      );
    case 'progress':
      return (
        <div className="dashboard-overview-progress">
          <div className="dashboard-overview-progress-total">
            <strong>
              {data.percent}
              <span>%</span>
            </strong>
            <span>
              Zamknięte: {data.closed_count} z {data.count}
            </span>
          </div>
          <progress max={100} value={data.percent} aria-label="Odsetek zamkniętych zadań">
            {data.percent}%
          </progress>
          <p className="dashboard-overview-caption">{data.caption}</p>
          <CountBreakdown entries={data.statuses} />
        </div>
      );
  }
}

export default function Gadget({ data, preview = false }: { data: GadgetData; preview?: boolean }) {
  return (
    <article className="dashboard-panel pulpit-gadget" data-gadget-id={data.id || undefined}>
      <header className="dashboard-panel-header pulpit-gadget-header">
        <h2>{data.label}</h2>
        <Icon name={data.icon} />
      </header>
      {preview ? (
        <div className="pulpit-gadget-body pulpit-gadget-empty-state">
          <Icon name={data.icon} className="pulpit-gadget-empty-icon" />
          <p className="pulpit-gadget-empty">Dane pojawią się po zapisaniu układu.</p>
        </div>
      ) : data.unavailable ? (
        <div className="pulpit-gadget-body">
          <div className="pulpit-gadget-empty-state">
            <Icon name="lock" className="pulpit-gadget-empty-icon" />
            <p className="pulpit-gadget-empty">Nie masz dostępu do źródła danych tego gadżetu.</p>
          </div>
        </div>
      ) : (
        <GadgetContent data={data} />
      )}
    </article>
  );
}
