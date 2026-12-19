import { t, locale } from './i18n';
import { dateLabel } from '../spaces/types';
import { Icon } from './Icon';

export function TaskMetadata({
  item,
  showDate = true,
}: {
  item: {
    tags_count: number;
    attachments_count: number;
    due_urgency: string;
    due_at?: string | null;
  };
  showDate?: boolean;
}) {
  return (
    <>
      <span
        className="tasks-row-tags"
        title={item.tags_count ? t('Tagi: {count}', { count: item.tags_count }) : undefined}
      >
        {item.tags_count > 0 ? (
          <>
            <Icon name="tag" />
            {item.tags_count}
          </>
        ) : null}
      </span>
      <span
        className="tasks-row-attachments"
        title={
          item.attachments_count
            ? t('Załączniki: {count}', { count: item.attachments_count })
            : undefined
        }
      >
        {item.attachments_count > 0 ? (
          <>
            <Icon name="paperclip" />
            {item.attachments_count}
          </>
        ) : null}
      </span>
      <span
        className={`tasks-row-date tasks-row-due tasks-row-due--${item.due_urgency}`}
        title={
          item.due_at
            ? t('Termin: {date}', { date: dateLabel(item.due_at, true) })
            : t('Brak terminu')
        }
      >
        {item.due_at ? <Icon name="flame" /> : null}
        {showDate && item.due_at ? (
          <time dateTime={item.due_at}>
            {new Date(item.due_at).toLocaleDateString(locale, {
              timeZone: 'Europe/Warsaw',
              day: 'numeric',
              month: 'short',
            })}
          </time>
        ) : null}
      </span>
    </>
  );
}
