import type { AnchorHTMLAttributes, HTMLAttributes } from 'react';
import type { TaskRowData } from '../spaces/types';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { TaskMetadata } from './TaskMetadata';
import { TaskPriority } from './TaskPriority';
import { t } from './i18n';
import { issueTypeBadgeStyle, issueTypeIconStyle } from './issue-type-color';
import { statusColorStyle } from './status-color';

export function ItemType({ item }: { item: TaskRowData }) {
  return (
    <span
      className="tasks-issue-type"
      style={issueTypeBadgeStyle(item.type_color)}
      title={t('Typ zgłoszenia: {type_label}', { type_label: item.type_label })}
    >
      <Icon name={item.type_icon} style={issueTypeIconStyle(item.type_color)} />
      <span>{item.type_label}</span>
    </span>
  );
}

export function TaskPlanning({ item }: { item: TaskRowData }) {
  return (
    <>
      {item.scrum ? (
        <span
          className="work-item-points"
          title={
            item.points === null
              ? t('Brak estymacji')
              : t('Estymacja: {points} pkt', { points: item.points })
          }
        >
          {item.points ?? '—'}
        </span>
      ) : null}
      <span
        className="work-backlog-assignee work-backlog-assignee--named"
        title={item.assignee?.label || t('Brak wykonawcy')}
      >
        {item.assignee ? (
          <Avatar data={item.assignee.avatar} className="tasks-issue-mini-avatar" />
        ) : (
          <Icon name="user" />
        )}
        <span className="work-assignee-name">{item.assignee?.label || t('Nie przypisano')}</span>
      </span>
    </>
  );
}

interface TaskIdentityProps {
  item: TaskRowData;
  titleContext?: string;
  linkProps?: (title: string) => AnchorHTMLAttributes<HTMLAnchorElement>;
}

export function TaskIdentity({
  item,
  titleContext = item.type_label,
  linkProps = (title) => ({ href: item.url, title }),
  showBlockIcon = true,
}: TaskIdentityProps & { showBlockIcon?: boolean }) {
  return (
    <>
      <TaskPriority value={item.priority} label={item.priority_label} />
      <a className="work-item-key" {...linkProps(`${item.key} · ${item.title}`)}>
        {item.key}
      </a>
      <span
        className={`status-indicator status-${item.category}`}
        style={statusColorStyle(item.status_color)}
        title={item.status_label}
        aria-label={item.status_label}
      />
      <a
        className="tasks-row-title"
        {...linkProps(`${item.key} · ${item.title} · ${titleContext}`)}
      >
        <span className="tasks-row-title-content">
          <span className="tasks-row-title-main">
            <span className="tasks-row-title-text">{item.title}</span>
            {showBlockIcon && item.blocked ? (
              <span
                className="work-blocked-indicator"
                title={t('Zablokowane: {reason}', { reason: item.blocked.reason })}
                aria-label={t('Zablokowane: {reason}', { reason: item.blocked.reason })}
              >
                <Icon name="circle-alert" />
              </span>
            ) : null}
          </span>
        </span>
      </a>
    </>
  );
}

interface TaskRowProps
  extends TaskIdentityProps,
    Pick<HTMLAttributes<HTMLElement>, 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onDrop'> {
  'data-work-motion-item'?: number;
  draggable?: boolean;
  selection?: {
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
  };
}

export function TaskRow({ item, selection, titleContext, linkProps, ...drag }: TaskRowProps) {
  const classes = [
    'tasks-issue-row work-issue-row work-issue-row--list',
    !selection && 'work-issue-row--unselectable',
    drag.draggable && 'work-issue-row--draggable',
    item.category === 'closed' && 'completed',
    selection?.checked && 'checked',
  ];
  return (
    <article className={classes.filter(Boolean).join(' ')} {...drag}>
      {selection ? (
        <input
          type="checkbox"
          className="tasks-row-checkbox"
          aria-label={t('Zaznacz {key} · {title}', { key: item.key, title: item.title })}
          checked={selection.checked}
          disabled={selection.disabled}
          onChange={(event) => selection.onChange(event.target.checked)}
        />
      ) : null}
      <TaskIdentity item={item} titleContext={titleContext} linkProps={linkProps} />
      <ItemType item={item} />
      <TaskPlanning item={item} />
      <TaskMetadata item={item} />
    </article>
  );
}
