import type { MouseEvent } from 'react';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import type { NotificationItem } from './types';
import type { ItemAction } from './notificationState';

export default function NotificationRow({
  item,
  disabled,
  onOpen,
  onAction,
}: {
  item: NotificationItem;
  disabled: boolean;
  onOpen: (event: MouseEvent<HTMLAnchorElement>, item: NotificationItem) => void;
  onAction: (action: ItemAction, key: string) => void;
}) {
  const reminder = item.event_type === 'reminder';
  function button(action: ItemAction, icon: string, label: string) {
    return (
      <button
        type="button"
        className="tasks-icon-button"
        data-notification-action={action}
        disabled={disabled}
        title={label}
        aria-label={label}
        onClick={() => onAction(action, item.key)}
      >
        <Icon name={icon} />
      </button>
    );
  }
  return (
    <article
      className={'notification-card' + (item.is_read ? '' : ' is-unread')}
      role="listitem"
      data-notification-key={item.key}
    >
      <a
        href={item.url}
        className="notification-card__link"
        onClick={(event) => onOpen(event, item)}
      >
        {reminder ? (
          <span className="notification-card__reminder" aria-hidden="true">
            <Icon name="calendar-clock" />
          </span>
        ) : (
          <Avatar data={item.actor_avatar} className="dashboard-notification-avatar" />
        )}
        <span className="notification-card__body">
          <span className="notification-card__meta">
            {!item.is_read && (
              <span className="notification-card__dot" title={t('Nieprzeczytane')}>
                <span className="u-sr-only">{t('Nieprzeczytane')}</span>
              </span>
            )}
            <span className="notification-card__actor">{item.actor_label}</span>
            <span className="notification-card__event">{item.event_label}</span>
            <time dateTime={item.created_at} title={item.full_date}>
              {item.time}
            </time>
          </span>
          <strong className="notification-card__title">{item.title}</strong>
          {item.details.map((detail, index) => (
            <span key={index} className="notification-card__detail">
              {detail.label !== t('Komentarz') ? detail.label + ': ' : ''}
              {detail.from_label ? detail.from_label + ' → ' : ''}
              {detail.text}
            </span>
          ))}
          <span className="notification-card__location" title={item.location_label}>
            <span className="notification-card__key">#{item.object_id}</span>
            <span>{item.workplace_label}</span>
            <Icon name="chevron-right" />
            <span>{item.space_label}</span>
          </span>
        </span>
      </a>
      <div className="notification-card__actions" role="group" aria-label={item.title}>
        {!item.is_archived &&
          (item.is_read
            ? button('unread', 'mail', t('Oznacz jako nieprzeczytane'))
            : button('read', 'circle-check', t('Oznacz jako przeczytane')))}
        {item.is_archived
          ? button('restore', 'rotate-ccw', t('Przywróć z archiwum'))
          : button('archive', 'archive', t('Przenieś do archiwum'))}
        {button('delete', 'trash-2', t('Usuń powiadomienie'))}
      </div>
    </article>
  );
}
