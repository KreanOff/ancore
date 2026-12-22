import { type DragEvent, type KeyboardEvent, memo } from 'react';
import { t } from '../shared/i18n';
import { TaskMetadata } from '../shared/TaskMetadata';
import { ItemType, TaskIdentity, TaskPlanning, TaskRow } from '../shared/TaskRow';
import { Icon } from '../shared/Icon';
import type { DetailData, Item } from './types';
import { flowAge } from './kanban';
export { TaskPriority as Priority } from '../shared/TaskPriority';

export interface ActionsProps {
  item: Item;
  data: DetailData;
  busy: boolean;
  onReorder?: (item: Item, step: -1 | 1, link: HTMLAnchorElement) => void;
  onDragStart: (event: DragEvent, item: Item) => void;
  onDragEnd: () => void;
  onDrop: (event: DragEvent, group: string | number | null, before: Item) => void;
}

function dragProps({ item, data, busy, onDragStart, onDragEnd, onDrop }: ActionsProps) {
  const identity = { 'data-work-motion-item': item.id };
  if (data.view === 'list') return { ...identity, draggable: false };
  return {
    ...identity,
    draggable: item.editable && data.sort.manual && !busy,
    onDragStart: (event: DragEvent) => onDragStart(event, item),
    onDragEnd,
    onDrop: (event: DragEvent) =>
      onDrop(event, data.view === 'board' ? item.status : item.sprint_id, item),
  };
}

function itemLink(item: Item, onReorder: ActionsProps['onReorder'], title: string) {
  const link = { href: item.url, title };
  if (!onReorder || !item.editable) return link;
  return {
    ...link,
    title: t('{title}\nAlt + ↑ lub ↓ przesuwa zadanie o jedno miejsce.', {
      title,
    }),
    'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
    'aria-describedby': 'work-reorder-help',
    onKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
      if (
        event.defaultPrevented ||
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
      )
        return;
      event.preventDefault();
      if (!event.repeat) onReorder(item, event.key === 'ArrowUp' ? -1 : 1, event.currentTarget);
    },
  };
}

export function TimelineItemRow({ item }: { item: Item }) {
  return (
    <article
      className={`tasks-issue-row work-issue-row work-issue-row--timeline ${item.category === 'closed' ? 'completed' : ''}`}
    >
      <TaskIdentity item={item} />
    </article>
  );
}
interface RowProps extends ActionsProps {
  selected: boolean;
  select: (item: Item, checked: boolean) => void;
}
export const ItemRow = memo(function ItemRow(props: RowProps) {
  const { item, data, selected, select } = props,
    planning = data.view === 'backlog';
  return (
    <TaskRow
      item={item}
      {...dragProps(props)}
      linkProps={(title) => itemLink(item, props.onReorder, title)}
      selection={{
        checked: selected,
        disabled: planning && !item.editable,
        onChange: (checked) => select(item, checked),
      }}
    />
  );
});
export const ItemCard = memo(function ItemCard(props: ActionsProps & { order: number }) {
  const { item } = props;
  return (
    <article
      className={`tasks-issue-row work-issue-row work-sprint-card ${item.category === 'closed' ? 'completed' : ''}`}
      style={{ order: props.order }}
      {...dragProps(props)}
    >
      <TaskIdentity
        item={item}
        linkProps={(title) => itemLink(item, props.onReorder, title)}
        showBlockIcon={false}
      />
      <div className="work-sprint-card-details">
        <TaskMetadata item={item} />
      </div>
      <div className="work-sprint-card-meta" aria-label={t('Metadane zadania')}>
        <ItemType item={item} />
        <TaskPlanning item={item} />
      </div>
      {item.blocked ? (
        <div className="work-card-blocked" aria-label={t('Blokada zadania')}>
          <span>
            <Icon name="circle-alert" /> {t('Zablokowane ·')} {flowAge(item.blocked.at)}
          </span>
          <span className="work-card-blocked-reason" title={item.blocked.reason}>
            {item.blocked.reason}
          </span>
          {item.blocked.responsible ? (
            <span>
              {t('Odpowiedzialny:')} {item.blocked.responsible.label}
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
});
