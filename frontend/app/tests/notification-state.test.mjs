import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replacePage, updateItem } from '../src/shell/notificationState.ts';

function inbox(view = 'all') {
  return {
    items: Array.from({ length: 20 }, (_, i) => ({ key: 'spaces:' + (42 - i), is_read: false })),
    filters: { view, workspace: '5' },
    snapshot: 'original',
    next_cursor: 'older',
    count: 20,
    total: 24,
    deletable_count: 24,
    filtered_unread_count: 24,
    workspace_unread_count: 24,
    unread_count: 30,
    revision: [null, 42],
  };
}

test('read and unread preserve older rows, current workspace, and signed bulk scope', () => {
  const first = inbox();
  const second = replacePage(first, {
    ...first,
    next_cursor: '',
    count: 4,
    items: first.items.slice(0, 4).map((_, i) => ({ key: 'spaces:' + (22 - i), is_read: false })),
  });
  const key = second.items.at(-1).key;
  const read = updateItem(second, key, 'read', { unread_count: 29, revision: first.revision });
  assert.equal(read.items.at(-1).is_read, true);
  assert.equal(read.items.length, 4);
  assert.equal(read.filtered_unread_count, 23);
  assert.equal(read.workspace_unread_count, 23);
  assert.equal(read.snapshot, first.snapshot);
  assert.deepEqual(updateItem(read, key, 'unread', first), second);
  assert.equal(first.items.length, 20);
});

test('processing the last visible unread entry keeps access to older results', () => {
  let page = inbox('unread');
  for (const item of page.items) {
    page = updateItem(page, item.key, 'read', { unread_count: page.unread_count - 1 });
  }
  assert.equal(page.items.length, 0);
  assert.equal(page.next_cursor, 'older');
  assert.equal(page.total, 4);
  assert.equal(page.deletable_count, 4);
  assert.equal(page.filtered_unread_count, 4);
});

test('archiving marks an entry read and restoring or deleting it leaves other counts alone', () => {
  const page = inbox('mentions');
  page.workspace_unread_count = 28;
  const item = page.items[0];
  const archived = updateItem(page, item.key, 'archive', { unread_count: 29 });
  assert.equal(archived.items.length, 19);
  assert.equal(archived.total, 23);
  assert.equal(archived.deletable_count, 23);
  assert.equal(archived.workspace_unread_count, 27);
  assert.equal(archived.filtered_unread_count, 23);
  const archive = {
    ...archived,
    filters: { view: 'archived', workspace: '5' },
    items: [{ ...item, is_archived: true, is_read: true }],
    count: 1,
    total: 1,
    deletable_count: 1,
    next_cursor: '',
    filtered_unread_count: 0,
  };
  for (const action of ['restore', 'delete']) {
    const next = updateItem(archive, item.key, action, { unread_count: 29, revision: [null, 41] });
    assert.equal(next.items.length, 0);
    assert.equal(next.total, 0);
    assert.equal(next.workspace_unread_count, 27);
    assert.equal(next.filtered_unread_count, 0);
    assert.equal(next.unread_count, 29);
  }
});

test('switching pages or reading an older entry cannot acknowledge newer arrivals', () => {
  const first = inbox();
  const live = { revision: [null, 43], unread_count: 31 };
  const page = replacePage(first, {
    ...first,
    ...live,
    items: [{ key: 'spaces:22', is_read: false }],
  });
  assert.deepEqual(page.revision, first.revision);
  const read = updateItem(page, 'spaces:22', 'read', { ...live, unread_count: 30 });
  assert.deepEqual(read.revision, first.revision);
  assert.equal(read.unread_count, 29);
});
