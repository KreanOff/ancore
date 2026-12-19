import type { Inbox, Summary } from './types';

export type ItemAction = 'read' | 'unread' | 'archive' | 'restore' | 'delete';

// A later page has a live summary, but it cannot contain arrivals after the snapshot.
export function appendPage(inbox: Inbox, page: Inbox): Inbox {
  const items = [...inbox.items, ...page.items];
  return {
    ...page,
    items,
    count: items.length,
    revision: inbox.revision,
    unread_count: inbox.unread_count,
  };
}

// The cursor points after a timestamp and key, even if a row leaves this view.
// Keep the loaded pages and signed bulk-action snapshot until an explicit refresh.
export function updateItem(inbox: Inbox, key: string, action: ItemAction, summary: Summary): Inbox {
  const item = inbox.items.find((row) => row.key === key);
  if (!item) return inbox;

  const read = action === 'restore' ? item.is_read : action !== 'unread';
  const remove =
    action === 'archive' ||
    action === 'restore' ||
    action === 'delete' ||
    (read && inbox.filters.view === 'unread');
  const items = remove
    ? inbox.items.filter((row) => row !== item)
    : inbox.items.map((row) => (row === item ? { ...row, is_read: read } : row));
  const unreadDelta = Number(!read && !remove) - Number(!item.is_read);
  const activeDelta = item.is_archived ? Number(action === 'restore' && !read) : unreadDelta;
  return {
    ...inbox,
    unread_count: inbox.unread_count + activeDelta,
    revision: action === 'delete' ? summary.revision : inbox.revision,
    items,
    count: items.length,
    total: inbox.total - Number(remove),
    deletable_count: inbox.deletable_count - Number(remove),
    filtered_unread_count: Math.max(0, inbox.filtered_unread_count + unreadDelta),
    workspace_unread_count: inbox.filters.workspace
      ? Math.max(0, inbox.workspace_unread_count + activeDelta)
      : summary.unread_count,
  };
}
