import { t, locale } from './i18n';
import { dateLabel } from '../spaces/types';
import { Icon } from './Icon';

let shortDateFormat: Intl.DateTimeFormat | undefined;

function shortDate(date: Date) {
  if (Number.isNaN(date.getTime())) return date.toString();
  shortDateFormat ??= new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Warsaw',
    day: 'numeric',
    month: 'short',
  });
  return shortDateFormat.format(date);
}

export function TaskMetadata({
  item,
}: {
  item: {
    tags_count: number;
    attachments_count: number;
    due_urgency: string;
    due_at?: string | null;
  };
}) {
  const due = item.due_at ? new Date(item.due_at) : null;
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
        title={due ? t('Termin: {date}', { date: dateLabel(due, true) }) : t('Brak terminu')}
      >
        {due ? <Icon name="flame" /> : null}
        {due ? <time dateTime={item.due_at ?? undefined}>{shortDate(due)}</time> : null}
      </span>
    </>
  );
}
