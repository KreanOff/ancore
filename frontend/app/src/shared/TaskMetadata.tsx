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
        title={item.tags_count ? `Tagi: ${item.tags_count}` : undefined}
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
        title={item.attachments_count ? `Załączniki: ${item.attachments_count}` : undefined}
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
        title={item.due_at ? `Termin: ${dateLabel(item.due_at, true)}` : 'Brak terminu'}
      >
        {item.due_at ? <Icon name="flame" /> : null}
        {showDate && item.due_at ? (
          <time dateTime={item.due_at}>
            {new Date(item.due_at).toLocaleDateString('pl-PL', {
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
