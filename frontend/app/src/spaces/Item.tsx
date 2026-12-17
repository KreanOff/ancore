import { TaskMetadata } from '../shared/TaskMetadata';
import { issueTypeBadgeStyle, issueTypeIconStyle } from '../shared/issue-type-color';
import { statusColorStyle } from '../shared/status-color';
import { type DragEvent, type KeyboardEvent } from 'react';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { dateLabel, type DetailData, type Item } from './types';
import { flowAge } from './kanban';
import { TaskPriority as Priority } from '../shared/TaskPriority';
export { Priority };
export function ItemType({ item }: { item: Item }) {
  return (
    <span
      className="tasks-issue-type"
      style={issueTypeBadgeStyle(item.type_color)}
      title={`Typ zgłoszenia: ${item.type_label}`}
    >
      <Icon name={item.type_icon} style={issueTypeIconStyle(item.type_color)} />
      <span>{item.type_label}</span>
    </span>
  );
}
function Planning({
  item,
  scrum,
  showAssigneeName = false,
}: {
  item: Item;
  scrum: boolean;
  showAssigneeName?: boolean;
}) {
  return (
    <>
      {scrum ? (
        <span
          className="work-item-points"
          title={item.points === null ? 'Brak estymacji' : `Estymacja: ${item.points} pkt`}
        >
          {item.points ?? '—'}
        </span>
      ) : null}
      <span
        className={`work-backlog-assignee${showAssigneeName ? ' work-backlog-assignee--named' : ''}`}
        title={item.assignee?.label || 'Brak wykonawcy'}
      >
        {item.assignee ? (
          <Avatar data={item.assignee.avatar} className="tasks-issue-mini-avatar" />
        ) : (
          <Icon name="user" />
        )}
        {showAssigneeName ? (
          <span className="work-assignee-name">{item.assignee?.label || 'Nie przypisano'}</span>
        ) : null}
      </span>
    </>
  );
}
export interface ActionsProps {
  item: Item;
  data: DetailData;
  busy: boolean;
  onReorder?: (item: Item, step: -1 | 1, link: HTMLAnchorElement) => void;
}

function itemLink(item: Item, onReorder: ActionsProps['onReorder'], title?: string) {
  const link = { href: item.url, title };
  if (!onReorder || !item.editable) return link;
  return {
    ...link,
    title: `${title ?? item.title}\nAlt + ↑ lub ↓ przesuwa zadanie o jedno miejsce.`,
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

function ItemIdentity({ item, onReorder }: Pick<ActionsProps, 'item' | 'onReorder'>) {
  return (
    <>
      <Priority value={item.priority} label={item.priority_label} />
      <a className="work-item-key" {...itemLink(item, onReorder, `${item.key} · ${item.title}`)}>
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
        {...itemLink(item, onReorder, `${item.key} · ${item.title} · ${item.type_label}`)}
      >
        <span className="tasks-row-title-content">
          <span className="tasks-row-title-main">
            <span className="tasks-row-title-text">{item.title}</span>
            {item.blocked ? (
              <span
                className="work-blocked-indicator"
                title={`Zablokowane: ${item.blocked.reason}`}
                aria-label={`Zablokowane: ${item.blocked.reason}`}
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
export function TimelineItemRow({ item }: { item: Item }) {
  return (
    <article
      className={`tasks-issue-row work-issue-row work-issue-row--timeline ${item.category === 'closed' ? 'completed' : ''}`}
    >
      <ItemIdentity item={item} />
      <Planning item={item} scrum={false} showAssigneeName />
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
    <article
      data-work-motion-item={item.id}
      className={`tasks-issue-row work-issue-row work-issue-row--planning ${planning && item.editable && data.sort.manual ? 'work-issue-row--draggable' : ''} ${item.category === 'closed' ? 'completed' : ''} ${selected ? 'checked' : ''}`}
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
    >
      <input
        type="checkbox"
        className="tasks-row-checkbox"
        aria-label={`Zaznacz ${item.key} · ${item.title}`}
        checked={selected}
        disabled={planning && !item.editable}
        onChange={(event) => select(event.target.checked)}
      />
      <ItemIdentity item={item} onReorder={props.onReorder} />
      <ItemType item={item} />
      <Planning item={item} scrum={data.space.template === 'scrum'} showAssigneeName={!planning} />
      <TaskMetadata item={item} showDate={!planning} />
    </article>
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
  const { item, data } = props,
    scrum = data.space.template === 'scrum';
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
      <Priority value={item.priority} label={item.priority_label} />
      <a
        className="work-item-key"
        {...itemLink(item, props.onReorder, `${item.key} · ${item.title}`)}
      >
        {item.key}
      </a>
      <span
        className={`status-indicator status-${item.category}`}
        style={statusColorStyle(item.status_color)}
        title={item.status_label}
      />
      <a className="tasks-row-title" {...itemLink(item, props.onReorder)}>
        {item.title}
      </a>
      <div className="work-sprint-card-meta" aria-label="Metadane zadania">
        <ItemType item={item} />
        <Planning item={item} scrum={scrum} />
        <TaskMetadata item={item} showDate={false} />
      </div>
      {item.blocked ? (
        <div className="work-card-blocked" aria-label="Blokada zadania">
          <span>
            <Icon name="circle-alert" /> Zablokowane · {flowAge(item.blocked.at)}
          </span>
          <span className="work-card-blocked-reason" title={item.blocked.reason}>
            {item.blocked.reason}
          </span>
          {item.blocked.responsible ? (
            <span>Odpowiedzialny: {item.blocked.responsible.label}</span>
          ) : null}
        </div>
      ) : null}
      {item.flow?.stage_entered_at && item.category !== 'closed' ? (
        <div
          className="work-card-age"
          title={`W etapie od ${dateLabel(item.flow.stage_entered_at, true)}`}
        >
          <Icon name="clock" /> W etapie: {flowAge(item.flow.stage_entered_at)}
        </div>
      ) : null}
    </article>
  );
}
