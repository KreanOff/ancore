import { type DragEvent, type KeyboardEvent } from 'react';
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
  select: (checked: boolean) => void;
  dragging?: boolean;
  onDragStart?: (event: DragEvent) => void;
  onDragEnd?: () => void;
  onDrop?: (event: DragEvent) => void;
}
export function ItemRow(props: RowProps) {
  const { item, data, selected, select } = props,
    planning = data.view === 'backlog';
  return (
    <TaskRow
      item={item}
      data-work-motion-item={item.id}
      linkProps={(title) => itemLink(item, props.onReorder, title)}
      selection={{ checked: selected, disabled: planning && !item.editable, onChange: select }}
      draggable={planning && item.editable && data.sort.manual && !props.busy}
      onDragStart={props.onDragStart}
      onDragEnd={props.onDragEnd}
      onDragOver={
        props.dragging
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
            }
          : undefined
      }
      onDrop={props.onDrop}
    />
  );
}
export function ItemCard(
  props: ActionsProps & {
    dragging: boolean;
    onDragStart: (event: DragEvent) => void;
    onDragEnd: () => void;
    onDrop: (event: DragEvent) => void;
  },
) {
  const { item, data } = props;
  const drag = {
    'data-work-motion-item': item.id,
    draggable: item.editable && data.sort.manual && !props.busy,
    onDragStart: props.onDragStart,
    onDragEnd: props.onDragEnd,
    onDragOver: props.dragging
      ? (event: DragEvent) => {
          event.preventDefault();
          event.stopPropagation();
        }
      : undefined,
    onDrop: props.onDrop,
  };
  return (
    <article
      className={`tasks-issue-row work-issue-row work-sprint-card ${item.category === 'closed' ? 'completed' : ''}`}
      {...drag}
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
}
