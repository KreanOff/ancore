import { Icon } from '../shared/Icon';
import { statusColorStyle } from '../shared/status-color';
import type { Item } from '../spaces/types';

export function TaskWorkflowStatus({ item }: { item: Item }) {
  return (
    <div className="tasks-issue-field task-workflow-field">
      <span className="tasks-issue-field-label" id="task-workflow-label">
        Etap zadania
      </span>
      <div
        className="tasks-issue-value task-workflow__current"
        aria-label={`Bieżący etap: ${item.status_label}`}
        aria-live="polite"
      >
        <span
          className="tasks-status-badge"
          style={statusColorStyle(item.status_color)}
          title={item.status_label}
        >
          <Icon name={item.status_icon} />
          <span>{item.status_label}</span>
        </span>
      </div>
    </div>
  );
}

export function TaskWorkflowActions({
  item,
  disabled,
  pendingStatus,
  onTransition,
}: {
  item: Item;
  disabled: boolean;
  pendingStatus: string;
  onTransition: (status: string) => void;
}) {
  const transitions = item.transitions ?? [];
  const requested = transitions.find((status) => status.key === pendingStatus);
  return (
    <section
      className="tasks-issue-side-section task-workflow-actions"
      aria-label="Zmiana etapu zadania"
      aria-busy={!!requested}
    >
      {transitions.length ? (
        <div className="task-workflow__transitions" role="group" aria-label="Dostępne przejścia">
          {transitions.map((status) => (
            <button
              key={status.key}
              type="button"
              className="tasks-tag-topbar-button task-workflow__transition tasks-status-badge"
              style={statusColorStyle(status.color)}
              disabled={disabled}
              aria-label={`Przejdź do: ${status.label}`}
              title={status.policy || `Przejdź do: ${status.label}`}
              onClick={() => onTransition(status.key)}
            >
              <Icon name={status.icon} />
              <span>{status.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="task-workflow__hint">Brak dalszych przejść.</p>
      )}
      {requested ? (
        <p className="task-workflow__hint" role="status">
          Zapisywanie zmiany etapu na {requested.label}
        </p>
      ) : null}
    </section>
  );
}
