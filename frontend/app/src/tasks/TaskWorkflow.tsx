import { t } from '../shared/i18n';
import { Icon } from '../shared/Icon';
import { statusColorStyle } from '../shared/status-color';
import type { Item } from '../spaces/types';

export function statusChange(item: Item, status: string) {
  if (!item.transitions.some((transition) => transition.key === status)) return null;
  return {
    action: 'status',
    status,
    source_status: item.status,
    source_in_backlog: String(item.in_backlog),
  };
}

export function TaskWorkflowStatus({ item }: { item: Item }) {
  return (
    <div className="tasks-issue-field task-workflow-field">
      <span className="tasks-issue-field-label">{t('Etap zadania')}</span>
      <div
        className="tasks-issue-value task-workflow__current"
        aria-label={t('Bieżący etap: {status_label}', { status_label: item.status_label })}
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
      aria-label={t('Zmiana etapu zadania')}
      aria-busy={!!requested}
    >
      {transitions.length ? (
        <div
          className="task-workflow__transitions"
          role="group"
          aria-label={t('Dostępne przejścia')}
        >
          {transitions.map((status) => (
            <button
              key={status.key}
              type="button"
              className="tasks-tag-topbar-button task-workflow__transition tasks-status-badge"
              style={statusColorStyle(status.color)}
              disabled={disabled}
              aria-label={t('Przejdź do: {label}', { label: status.label })}
              title={status.policy || t('Przejdź do: {label}', { label: status.label })}
              onClick={() => onTransition(status.key)}
            >
              <Icon name={status.icon} />
              <span>{status.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="task-workflow__hint">{t('Brak dalszych przejść.')}</p>
      )}
      {requested ? (
        <p className="task-workflow__hint" role="status">
          {t('Zapisywanie zmiany etapu na')} {requested.label}
        </p>
      ) : null}
    </section>
  );
}
