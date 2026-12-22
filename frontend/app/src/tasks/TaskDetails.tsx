import type { ReactNode } from 'react';
import { Avatar } from '../shared/Avatar';
import { copyText } from '../shared/clipboard';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import { TaskPriority as Priority } from '../shared/TaskPriority';
import { ItemType } from '../shared/TaskRow';
import { dateLabel, type Item } from '../spaces/types';
import { TaskWorkflowActions, TaskWorkflowStatus } from './TaskWorkflow';
import type { TaskDetailsData } from './types';

function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tasks-issue-field">
      <span className="tasks-issue-field-label">{label}</span>
      <div className="tasks-issue-value">{children}</div>
    </div>
  );
}

function DateValue({ value, empty }: { value: string | null; empty: string }) {
  return value ? <time dateTime={value}>{dateLabel(value, true)}</time> : empty;
}

export function TaskDescription({ html }: { html: string }) {
  return html ? (
    // This field contains the server's allowlisted, escaped description markup.
    <div className="tasks-issue-description" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <p className="tasks-issue-description tasks-issue-muted">{t('Brak opisu')}</p>
  );
}

function TaskProperties({ item }: { item: Item }) {
  return (
    <>
      <Property label={t('Priorytet')}>
        <Priority value={item.priority} label={item.priority_label} />
        <span>{item.priority_label}</span>
      </Property>
      <Property label={t('Przypisane do')}>
        {item.assignee ? (
          <Avatar data={item.assignee.avatar} className="tasks-issue-mini-avatar" />
        ) : (
          <Icon name="user-round" />
        )}
        <span>{item.assignee?.label ?? t('Brak osoby')}</span>
      </Property>
      <Property label={t('Typ zgłoszenia')}>
        <ItemType item={item} />
      </Property>
    </>
  );
}

function TaskDates({ item }: { item: Item }) {
  return (
    <>
      <Property label={t('Data rozpoczęcia')}>
        <DateValue value={item.start_at} empty={t('Brak daty')} />
      </Property>
      <Property label={t('Termin zakończenia')}>
        <DateValue value={item.due_at} empty={t('Brak terminu')} />
      </Property>
    </>
  );
}

export function TaskSidebar({
  data,
  disabled,
  pendingStatus,
  onTransition,
  onError,
  feedback,
  showEstimate = false,
}: {
  data: TaskDetailsData;
  disabled: boolean;
  pendingStatus: string;
  onTransition: (status: string) => void;
  onError: (message: string) => void;
  feedback?: ReactNode;
  showEstimate?: boolean;
}) {
  return (
    <div className="work-task-sidebar">
      <aside className="tasks-issue-sidebar" aria-label={t('Szczegóły zadania')}>
        <div className="work-task-sidebar__feedback">{feedback}</div>
        <TaskWorkflowStatus item={data.item} />
        {data.can_edit ? (
          <TaskWorkflowActions
            item={data.item}
            disabled={disabled}
            pendingStatus={pendingStatus}
            onTransition={onTransition}
          />
        ) : null}
        <section className="tasks-issue-side-section" aria-label={t('Właściwości zadania')}>
          <h2>{t('Właściwości zadania')}</h2>
          <TaskProperties item={data.item} />
          {showEstimate ? (
            <Property label={t('Estymacja (punkty)')}>
              {data.item.points ?? t('Brak estymacji')}
            </Property>
          ) : null}
          <Property label={t('Kategoria')}>{data.item.task_type_label || '—'}</Property>
          <Property label={t('Grupa')}>{data.item.task_group_label || t('Brak grupy')}</Property>
          <Property label={t('Tagi')}>
            {data.tags.length ? (
              <span className="work-task-tags">
                {data.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </span>
            ) : (
              <>
                <Icon name="tag" />
                <span>{t('Brak tagów')}</span>
              </>
            )}
          </Property>
        </section>
        {data.planning_fields.length ? (
          <section className="tasks-issue-side-section" aria-label={t('Pola dodatkowe')}>
            <h2>{t('Pola dodatkowe')}</h2>
            {data.planning_fields.map((field) => (
              <Property label={field.label} key={field.name}>
                {field.value || '—'}
              </Property>
            ))}
          </section>
        ) : null}
        <section className="tasks-issue-side-section" aria-label={t('Terminy zadania')}>
          <h2>{t('Terminy')}</h2>
          <TaskDates item={data.item} />
          <Property label={t('Przypomnienie')}>
            <DateValue value={data.reminder_at} empty={t('Brak przypomnienia')} />
          </Property>
        </section>
        <section className="tasks-issue-side-section" aria-label={t('Informacje o zadaniu')}>
          <h2>{t('Informacje')}</h2>
          <Property label={t('Widoczność')}>
            <Icon name={data.visibility === 'private' ? 'lock' : 'users'} />
            <span>
              {data.visibility === 'private'
                ? t('Prywatne — wybrane osoby')
                : t('Publiczne — dostęp odziedziczony')}
            </span>
          </Property>
          <div className="tasks-issue-field">
            <span className="tasks-issue-field-label">{t('ID zadania')}</span>
            <strong className="tasks-issue-code">
              <span className="tasks-issue-code__value">{data.item.key}</span>
              <span className="tasks-issue-code__actions">
                <button
                  type="button"
                  className="tasks-issue-code__button"
                  aria-label={t('Kopiuj ID zadania')}
                  onClick={() => {
                    void copyText(data.item.key)
                      .then(() => window.showNotification?.(t('Skopiowano ID zadania.'), 'success'))
                      .catch(() => onError(t('Nie udało się skopiować ID.')));
                  }}
                >
                  <Icon name="copy" />
                </button>
              </span>
            </strong>
          </div>
          <div className="tasks-issue-field">
            <span className="tasks-issue-field-label">{t('Utworzył')}</span>
            <strong className="tasks-issue-person">
              {data.created_by ? (
                <>
                  <Avatar data={data.created_by.avatar} className="tasks-issue-mini-avatar" />
                  {data.created_by.name}
                </>
              ) : (
                'System'
              )}
            </strong>
          </div>
          <div className="tasks-issue-field">
            <span className="tasks-issue-field-label">{t('Utworzono')}</span>
            <strong>{dateLabel(data.created_at, true)}</strong>
          </div>
          <div className="tasks-issue-field">
            <span className="tasks-issue-field-label">{t('Zamknięto')}</span>
            <strong className="tasks-issue-muted">
              {dateLabel(data.completion_date, true) || t('Nie zamknięto')}
            </strong>
          </div>
        </section>
      </aside>
    </div>
  );
}
