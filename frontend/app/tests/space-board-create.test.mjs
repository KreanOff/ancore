import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build, transform } from 'esbuild';
import { createElement, memo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { t } from '../src/shared/i18n.ts';

// Exercise the production board render and callbacks with only hooks and HTTP controlled.
const source = ts.createSourceFile(
  'DetailPage.tsx',
  await readFile(new URL('../src/spaces/DetailPage.tsx', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const detail = source.statements.find(
  (node) => ts.isFunctionDeclaration(node) && node.name?.text === 'DetailPage',
);
assert.ok(detail, 'the production detail component must exist');
const { code } = await transform(detail.getText(), {
  loader: 'tsx',
  format: 'cjs',
  jsx: 'automatic',
});
const require = createRequire(import.meta.url);
const itemModule = { exports: {} };
const itemBundle = await build({
  entryPoints: [new URL('../src/spaces/Item.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
vm.runInNewContext(itemBundle.outputFiles[0].text, {
  module: itemModule,
  exports: itemModule.exports,
  require,
});
const kanbanModule = { exports: {} };
vm.runInNewContext(
  (
    await transform(await readFile(new URL('../src/spaces/kanban.ts', import.meta.url), 'utf8'), {
      loader: 'ts',
      format: 'cjs',
    })
  ).code,
  { module: kanbanModule, exports: kanbanModule.exports, require: () => ({ t }) },
);
const flush = () => new Promise((resolve) => setImmediate(resolve));

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  return [element, ...nodes(element.props?.children)];
}

function board(path = '/space/produkt/') {
  return {
    space: { id: 7, name: 'Produkt', url: path, template: 'kanban' },
    view: 'board',
    filters: { assignee: 'me' },
    can_edit: true,
    can_manage: false,
    active_sprint: null,
    modal: null,
    sort: { manual: false },
    columns: [
      { key: 'new', label: 'Do zrobienia', category: 'new', count: 0 },
      { key: 'review', label: 'Do sprawdzenia', category: 'in_progress', count: 1 },
    ].map((column) => ({
      ...column,
      create_item_url:
        path +
        'items/create/?view=board&assignee=me&sort=title_asc&status=review&initial_status=' +
        column.key,
    })),
    items: [{ id: 41, key: 'PRO-41', status: 'review', editable: true }],
  };
}

function harness(data = board()) {
  class HTMLElement {}
  const trigger = new HTMLElement();
  const states = [],
    refs = [],
    memos = [],
    effects = [],
    listeners = new Map(),
    requests = [],
    locations = [],
    navigations = [],
    initial = {
      data,
      url:
        data.space.url +
        `?view=${data.view}&assignee=me` +
        (data.sort.manual ? '' : '&sort=title_asc'),
      api_url: '/api/v1/page/',
    },
    response = {
      type: 'form',
      data: { action: data.columns[0].create_item_url, return_url: initial.url },
    },
    controls = { response, failure: null, wait: null, modalOpen: false };
  const surface = {
    activeElement: trigger,
    body: new HTMLElement(),
    visibilityState: 'visible',
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
    querySelector: () => (controls.modalOpen ? {} : null),
  };
  let stateIndex = 0,
    refIndex = 0,
    memoIndex = 0;
  function useMemo(create, deps) {
    const index = memoIndex++;
    const previous = memos[index];
    if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i])))
      memos[index] = { deps, value: create() };
    return memos[index].value;
  }
  const module = { exports: {} };
  vm.runInNewContext(code, {
    t,
    module,
    exports: module.exports,
    require,
    ...kanbanModule.exports,
    AbortController,
    AbortSignal,
    Error,
    FormData,
    HTMLElement,
    Set,
    URL,
    queueMicrotask,
    location: { origin: 'http://localhost' },
    window: surface,
    document: surface,
    useMemo,
    useCallback: (callback, deps) => useMemo(() => callback, deps),
    useState(value) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = value;
      return [
        states[index],
        (next) => {
          states[index] = typeof next === 'function' ? next(states[index]) : next;
        },
      ];
    },
    useRef(value) {
      const index = refIndex++;
      if (!(index in refs)) refs[index] = { current: value };
      return refs[index];
    },
    useEffect(effect) {
      effects.push(effect);
    },
    useLayoutEffect(effect) {
      effect();
    },
    useItemMotion: () => ({
      root: { current: null },
      capture() {},
      start: () => true,
      target: (event) => controls.target?.(event) ?? null,
      clearDrag() {},
      prepareDrop: () => (controls.dropped = true),
    }),
    SpaceHeader: 'SpaceHeader',
    Avatar: 'Avatar',
    Icon: 'Icon',
    ItemToolbar: 'ItemToolbar',
    hasItemFilters: () => false,
    ItemCard: 'ItemCard',
    ItemRow: 'ItemRow',
    LoadMore: 'LoadMore',
    Pagination: 'Pagination',
    ToolbarSelectionActions: 'ToolbarSelectionActions',
    Select: 'Select',
    dateLabel: () => '',
    StatusGroup: 'StatusGroup',
    FormDialog: 'FormDialog',
    errorMessage: (error) => error.message,
    setPageLocation: (url) => locations.push(url),
    navigate: (url) => navigations.push(url),
    async pageRequest(api, url, csrfToken, signal, body) {
      requests.push({ api, url, csrfToken, signal, body });
      if (controls.wait) await controls.wait;
      if (controls.failure) throw controls.failure;
      return controls.response;
    },
  });
  function render() {
    stateIndex = 0;
    refIndex = 0;
    memoIndex = 0;
    return nodes(module.exports.default({ initial, csrfToken: 'csrf-token' }));
  }
  const buttons = () =>
    render().filter(
      (node) => node.type === 'button' && node.props.className?.includes('work-board-create'),
    );
  return {
    initial,
    controls,
    trigger,
    document: surface,
    requests,
    locations,
    navigations,
    render,
    buttons,
    activateEffects: () => effects.splice(0).map((effect) => effect()),
    focus: () => listeners.get('focus')?.(),
    leave: (event) => listeners.get('ancore:before-navigate')?.(event),
  };
}

function orderedView(view) {
  const data = board('/workplaces/w_0123456789abcdefghijklmnop/space/produkt/');
  data.sort.manual = true;
  data.view = view;
  data.space.template = 'scrum';
  data.active_sprint = { id: 5 };
  data.sprints = [
    {
      id: 5,
      state: 'active',
      planning: { total: 4, finished: 0 },
      pagination: { start: 1, next: '/page/2/' },
    },
  ];
  data.backlog_totals = { total: 1, finished: 0 };
  data.items = [1, 2, 3, 4].map((id) => ({
    id,
    scrum: true,
    key: `PRO-${id}`,
    title: `Zadanie ${id}`,
    status: id === 2 ? 'new' : 'review',
    transitions: [{ key: 'new' }, { key: 'review' }],
    sprint_id: view === 'backlog' && id === 2 ? null : 5,
    rank: id * 100,
    editable: id !== 4,
    url: data.space.url + 'tasks/PRO-' + id + '/',
    action_url: data.space.url + 'items/PRO-' + id + '/action/?view=' + view + '&assignee=me',
  }));
  return data;
}

function renderItem(item) {
  const component = itemModule.exports[item.type];
  assert.equal(component.$$typeof, memo(() => null).$$typeof);
  return component.type(item.props);
}

function itemLinks(app, id) {
  const item = app.render().find((node) => node.props.item?.id === id);
  function links(element) {
    if (Array.isArray(element)) return element.flatMap(links);
    if (!element?.type) return [];
    if (element.type === 'a') return [element];
    if (typeof element.type === 'function') return links(element.type(element.props));
    return links(element.props.children);
  }
  return links(renderItem(item));
}

for (const view of ['list', 'backlog']) {
  test(`${view}: selection changes only one memoized row and reuses the groups`, () => {
    const data = orderedView(view);
    const field = view === 'list' ? 'status' : 'sprint_id';
    let groupReads = 0;
    data.items = Array.from({ length: 50 }, (_, index) => {
      const source = data.items[index % 2];
      return {
        ...source,
        id: index + 1,
        get [field]() {
          groupReads++;
          return source[field];
        },
      };
    });
    const app = harness(data);
    const rows = (tree) => tree.filter((node) => node.type === 'ItemRow');
    const before = rows(app.render());
    assert.equal(before.length, 50);
    assert.equal(groupReads, 50);
    renderItem(before[12]).props.selection.onChange(true);
    const tree = app.render();
    const after = rows(tree);
    assert.equal(groupReads, 50);
    assert.equal(after.length, 50);
    for (const [index, row] of after.entries()) {
      const previous = before[index].props;
      assert.equal(row.props.selected, index === 12);
      for (const key of Object.keys(row.props)) {
        if (key !== 'selected') assert.equal(row.props[key], previous[key], key);
      }
    }
    const actions = (tree) =>
      tree.find((node) => node.type === 'ItemToolbar').props.selectionActions.props;
    assert.equal(actions(tree).remove.disabled, false);
    renderItem(after[13]).props.selection.onChange(true);
    assert.equal(actions(app.render()).remove.disabled, true);
    renderItem(after[12]).props.selection.onChange(false);
    const selected = rows(app.render()).filter((row) => row.props.selected);
    assert.equal(selected.length, 1);
    assert.equal(selected[0].props.item, after[13].props.item);
  });
}

test('list and backlog render the same task fields, including assignee, points and due date', () => {
  const data = orderedView('backlog');
  const item = {
    ...data.items[0],
    type_label: 'Zadanie',
    type_color: '#2563eb',
    status_color: '#a93456',
    assignee: { label: 'Anna Nowak', avatar: {} },
    points: 0,
    due_at: '2026-12-16T12:00:00Z',
    tags_count: 2,
    attachments_count: 3,
    blocked: { reason: 'Brak danych' },
  };
  function row(view) {
    return renderToStaticMarkup(
      createElement(itemModule.exports.ItemRow, { data: { ...data, view }, item, selected: true }),
    );
  }
  const list = row('list');
  const backlog = row('backlog');
  assert.match(backlog, /draggable="true"/);
  assert.match(list, /draggable="false"/);
  assert.equal(backlog.slice(backlog.indexOf('<input')), list.slice(list.indexOf('<input')));
  assert.match(list, /work-assignee-name">Anna Nowak</);
  assert.match(list, /work-item-points" title="Estymacja: 0 pkt">0</);
  assert.match(list, /<time dateTime="2026-12-16T12:00:00Z">16 gru<\/time>/);
  assert.match(list, /--tasks-type-icon-color:#2563eb/);
  assert.match(list, /--tasks-status-color:#a93456/);
  assert.match(list, /work-blocked-indicator/);
  assert.match(list, /Tagi: 2/);
  assert.match(list, /Załączniki: 3/);
});

for (const [lang, locale] of [
  ['pl', 'pl-PL'],
  ['en', 'en-GB'],
]) {
  test(`${lang}: rows and cards reuse the Warsaw date formats across daylight saving changes`, () => {
    const module = { exports: {} };
    let formats = 0;
    vm.runInNewContext(itemBundle.outputFiles[0].text, {
      module,
      exports: module.exports,
      require,
      document: { documentElement: { lang } },
      window: {},
      Intl: {
        DateTimeFormat: class extends Intl.DateTimeFormat {
          constructor(...args) {
            super(...args);
            formats++;
          }
        },
      },
    });
    const data = orderedView('board');
    for (const due_at of ['2026-01-03T22:30:00Z', '2026-07-03T22:30:00Z']) {
      const item = { ...data.items[0], due_at };
      const date = new Date(due_at);
      const timeZone = 'Europe/Warsaw';
      const short = date.toLocaleDateString(locale, { timeZone, day: 'numeric', month: 'short' });
      const full = date.toLocaleString(locale, {
        timeZone,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      for (const component of [module.exports.ItemCard, module.exports.ItemRow]) {
        const html = renderToStaticMarkup(createElement(component, { data, item }));
        assert.ok(html.includes(`>${short}</time>`));
        assert.ok(html.includes(`title="Termin: ${full}"`));
      }
    }
    assert.equal(formats, 2);
  });
}

test('board cards show task details and blocks without the stage age', () => {
  const data = board();
  const item = {
    ...data.items[0],
    title: 'Diagnoza',
    assignee: { label: 'Anna Nowak', avatar: {} },
    due_at: '2026-12-16T12:00:00Z',
    flow: { stage_entered_at: '2026-12-14T12:00:00Z' },
    blocked: { reason: 'Brak danych', at: '2026-12-15T12:00:00Z' },
  };
  const card = renderToStaticMarkup(createElement(itemModule.exports.ItemCard, { data, item }));
  assert.match(card, /class="tasks-row-title-text">Diagnoza</);
  assert.match(card, /class="work-assignee-name">Anna Nowak</);
  assert.match(card, /<time dateTime="2026-12-16T12:00:00Z">16 gru<\/time>/);
  assert.match(card, /class="work-card-blocked-reason"/);
  assert.doesNotMatch(card, /work-blocked-indicator|tasks-row-checkbox|W etapie/);

  const unassigned = renderToStaticMarkup(
    createElement(itemModule.exports.ItemCard, { data, item: data.items[0] }),
  );
  assert.match(unassigned, /Nie przypisano/);
  assert.doesNotMatch(unassigned, /<time/);
});

test('starting and ending a drag reuses 250 cards while updating column drop permissions', () => {
  const data = orderedView('board');
  Object.assign(data.columns[0], { wip_limit: 125, wip_count: 125 });
  data.items = Array.from({ length: 250 }, (_, index) => ({
    ...data.items[index % 2],
    id: index + 1,
    key: `PRO-${index + 1}`,
  }));
  const app = harness(data);
  const cards = (tree) => tree.filter((node) => node.type === 'ItemCard');
  const before = cards(app.render());
  assert.equal(before.length, 250);
  const source = renderItem(before.find((card) => card.props.item.id === 1)).props;
  source.onDragStart({ dataTransfer: { setData() {} } });
  const during = app.render();
  const [full, allowed] = during.filter((node) => node.type === 'StatusGroup');
  assert.match(full.props.className, /is-drop-unavailable/);
  assert.equal(full.props.onDragOver, undefined);
  assert.equal(typeof allowed.props.onDragOver, 'function');
  source.onDragEnd();
  const after = app.render();
  for (const tree of [during, after]) {
    const current = cards(tree);
    assert.equal(current.length, before.length);
    current.forEach((card, i) => assert.equal(card, before[i]));
  }
  const column = after.find((node) => node.type === 'StatusGroup');
  assert.doesNotMatch(column.props.className, /is-drop-unavailable/);
  column.props.onDrop({ preventDefault() {}, stopPropagation() {} });
  assert.equal(app.requests.length, 0, 'a late drop after cancellation has no source');
});

test('loading more cards updates action URLs and disables dragging while waiting', async () => {
  const data = orderedView('board');
  const app = harness(data);
  const suffix = '&board_limit_new=100';
  data.columns[0].more_url = app.initial.url + suffix;
  const next = {
    ...data,
    items: data.items.map((item) => ({ ...item, action_url: item.action_url + suffix })),
  };
  app.controls.response = { type: 'space-detail', data: next, url: data.columns[0].more_url };
  const task = () => renderItem(app.render().find((node) => node.props.item?.id === 3)).props;
  assert.equal(task().draggable, true);
  app
    .render()
    .find((node) => node.type === 'LoadMore')
    .props.onLoad();
  assert.equal(task().draggable, false);
  await flush();
  assert.equal(task().draggable, true);
  itemLinks(app, 3)[0].props.onKeyDown({
    altKey: true,
    key: 'ArrowUp',
    currentTarget: app.trigger,
    preventDefault() {},
  });
  assert.equal(app.requests[1].url, next.items[2].action_url);
  await flush();
});

for (const view of ['board', 'backlog']) {
  test(`${view}: Alt+Arrow reorders in the same group, keeps focus and reports the new position`, async () => {
    const data = orderedView(view);
    const app = harness(data);
    const links = itemLinks(app, 3);
    assert.equal(links.length, 2);
    for (const link of links) {
      assert.equal(link.props['aria-keyshortcuts'], 'Alt+ArrowUp Alt+ArrowDown');
      assert.equal(link.props['aria-describedby'], 'work-reorder-help');
      assert.match(link.props.title, /Alt/);
    }
    const link = links[1].props;
    const target = {
      isConnected: true,
      focus: () => (app.document.activeElement = target),
      scrollIntoView: () => {},
    };
    const key = { key: 'ArrowUp', altKey: true, currentTarget: target, preventDefault() {} };
    link.onKeyDown({ ...key, altKey: false });
    link.onKeyDown({ ...key, repeat: true });
    link.onKeyDown({ ...key, ctrlKey: true });
    assert.equal(app.requests.length, 0);
    app.controls.response = {
      type: 'space-detail',
      data: { ...data, items: [data.items[2], data.items[0], data.items[1], data.items[3]] },
    };
    link.onKeyDown(key);
    link.onKeyDown(key);
    assert.equal(app.requests.length, 1, 'a pending reorder blocks repeated requests');
    const { url, body } = app.requests[0];
    assert.equal(url, data.items[2].action_url);
    assert.equal(body.get('action'), view === 'board' ? 'position' : 'plan');
    assert.equal(body.get('source_sprint'), '5');
    assert.equal(body.get('source_rank'), '300');
    assert.equal(body.get('before'), '1');
    assert.equal(body.get('after'), '');
    assert.equal(body.get('before_rank'), view === 'board' ? '100' : null);
    assert.equal(body.get('status'), view === 'board' ? 'review' : null);
    assert.equal(body.get('sprint'), view === 'backlog' ? '5' : null);
    app.document.activeElement = app.document.body;
    const ids = () =>
      app
        .render()
        .filter((node) => node.props.item)
        .map((node) => node.props.item.id);
    assert.deepEqual(ids(), view === 'board' ? [2, 3, 1, 4] : [3, 1, 4, 2]);
    assert.equal(app.document.activeElement, target);
    app.document.activeElement = app.trigger;
    await flush();
    assert.equal(app.requests[1].url, app.initial.url);
    assert.match(
      app.render().find((node) => node.props.role === 'status').props.children,
      /PRO-3.*pozycji 1/,
    );
    assert.equal(
      app.document.activeElement,
      app.trigger,
      'do not steal focus after the user tabs away',
    );
  });

  test(`${view}: manual order respects access, group boundaries and a failed save`, async () => {
    const data = orderedView(view);
    const app = harness(data);
    assert.equal(itemLinks(app, 4)[0].props.onKeyDown, undefined);
    const sorted = harness({ ...data, sort: { manual: false } });
    assert.equal(itemLinks(sorted, 3)[1].props['aria-keyshortcuts'], undefined);
    const readOnly = harness(data);
    readOnly.initial.read_only = true;
    assert.equal(itemLinks(readOnly, 3)[1].props.onKeyDown, undefined);
    const key = { key: 'ArrowUp', altKey: true, currentTarget: app.trigger, preventDefault() {} };
    itemLinks(app, 1)[0].props.onKeyDown(key);
    assert.equal(app.requests.length, 0);
    data.items[3].editable = true;
    itemLinks(app, 4)[0].props.onKeyDown({ ...key, key: 'ArrowDown' });
    assert.equal(app.requests.length, 0);
    if (view === 'backlog')
      assert.match(
        app.render().find((node) => node.props.role === 'status').props.children,
        /bieżącej strony/,
      );
    app.controls.failure = new Error('Zadanie zmieniło położenie.');
    itemLinks(app, 1)[0].props.onKeyDown({ ...key, key: 'ArrowDown' });
    assert.equal(app.requests[0].body.get('before'), '4');
    assert.equal(app.requests[0].body.get('after'), '3');
    await flush();
    const tree = app.render();
    assert.deepEqual(
      tree.filter((node) => node.props.item).map((node) => node.props.item.id),
      view === 'board' ? [2, 1, 3, 4] : [1, 3, 4, 2],
    );
    assert.ok(
      tree
        .find((node) => node.props.role === 'alert')
        .props.children.includes(app.controls.failure.message),
    );
  });

  test(`${view}: the shortcut leaves an active drag and its cross-group destination alone`, async () => {
    const data = orderedView(view);
    const app = harness(data);
    app.controls.response = { type: 'space-detail', data };
    const task = (id) => renderItem(app.render().find((node) => node.props.item?.id === id)).props;
    const destination = task(2);
    task(1).onDragStart({ dataTransfer: { setData() {} } });
    itemLinks(app, 3)[1].props.onKeyDown({ key: 'ArrowUp', altKey: true, preventDefault() {} });
    assert.equal(app.requests.length, 0);
    destination.onDrop({
      preventDefault() {},
      stopPropagation() {},
      currentTarget: { getBoundingClientRect: () => ({ top: 0, height: 20 }) },
      clientY: 2,
    });
    const { body } = app.requests[0];
    assert.equal(app.controls.dropped, true);
    assert.equal(body.get('before'), '2');
    assert.equal(body.get('after'), '');
    assert.equal(body.get('source_sprint'), '5');
    if (view === 'board') assert.equal(body.get('status'), 'new');
    else assert.equal(body.get('sprint'), '');
    await flush();
  });

  test(`${view}: a final drop target takes precedence over the hovered card without measuring it`, async () => {
    const data = orderedView(view);
    const app = harness(data);
    app.controls.response = { type: 'space-detail', data };
    const task = (id) => renderItem(app.render().find((node) => node.props.item?.id === id)).props;
    task(1).onDragStart({ dataTransfer: { setData() {} } });
    const event = { preventDefault() {}, stopPropagation() {} };
    app.controls.target = (actual) => {
      assert.equal(actual, event);
      return { group: view === 'board' ? 'review' : '5', before: 4, after: 3 };
    };
    task(3).onDrop(event);
    const { body } = app.requests[0];
    assert.equal(body.get('before'), '4');
    assert.equal(body.get('after'), '3');
    await flush();
  });
}

test('every editable board column offers creation, including empty columns', () => {
  const data = board(),
    app = harness(data),
    groups = app.render().filter((node) => node.type === 'StatusGroup');
  assert.equal(groups.length, 2);
  for (const [index, group] of groups.entries()) {
    const button = nodes(group).find(
      (node) => node.type === 'button' && node.props.className?.includes('work-board-create'),
    );
    assert.ok(button, `${data.columns[index].label} must offer creation`);
    assert.equal(button.props.type, 'button');
    assert.equal(button.props['aria-disabled'], false);
    assert.equal(button.props['aria-haspopup'], 'dialog');
    assert.equal(
      button.props['aria-label'],
      `Utwórz zadanie w statusie ${data.columns[index].label}`,
    );
    assert.ok(button.props.children.includes('Utwórz zadanie'));
  }
});

for (const path of ['/space/produkt/', '/workplaces/w_0123456789abcdefghijklmnop/space/produkt/']) {
  test(`column creation uses its exact API URL and the shared modal at ${path}`, async () => {
    const data = board(path),
      app = harness(data);
    for (const [index, column] of data.columns.entries()) {
      app.controls.response.data = {
        action: column.create_item_url,
        return_url: app.initial.url,
        form: { fields: [{ name: 'status', value: column.key }] },
      };
      app.buttons()[index].props.onClick();
      await flush();
      const request = app.requests[index];
      assert.equal(request.url, column.create_item_url);
      assert.equal(request.api, app.initial.api_url);
      assert.equal(request.csrfToken, 'csrf-token');
      assert.equal(request.body, undefined, 'opening a form must not create a task yet');
      assert.equal(request.signal.aborted, false);
      const modal = app.render().find((node) => node.type === 'FormDialog');
      assert.ok(modal);
      assert.equal(modal.props.data, app.controls.response.data);
      assert.equal(modal.props.api, app.initial.api_url);
      assert.equal(modal.props.csrfToken, 'csrf-token');
      assert.equal(modal.props.returnFocus, app.trigger);
      modal.props.onClose();
      assert.equal(
        app.render().some((node) => node.type === 'FormDialog'),
        false,
      );
    }
    assert.deepEqual(app.locations, [], 'opening and cancelling retains the board URL');
    assert.deepEqual(app.navigations, []);
  });
}

test('read-only boards and columns without an authorized creation URL hide the control', () => {
  const data = board();
  assert.equal(harness({ ...data, can_edit: false }).buttons().length, 0);
  data.columns[0].create_item_url = '';
  delete data.columns[1].create_item_url;
  const app = harness({ ...data, space: { ...data.space, template: 'scrum' } });
  assert.equal(app.buttons().length, 0);
});

test('only an inactive Scrum board shows sprint guidance and the backlog link in its task toolbar', () => {
  const toolbar = (data) =>
    harness(data)
      .render()
      .find((node) => node.type === 'ItemToolbar').props;
  const inactive = { ...orderedView('board'), active_sprint: null };
  for (const role of [
    { can_edit: false, can_manage: false },
    { can_edit: true, can_manage: false },
    { can_edit: true, can_manage: true },
  ]) {
    const { context, actions } = toolbar({ ...inactive, ...role });
    const message = renderToStaticMarkup(context);
    assert.match(message, /Brak aktywnego sprintu/);
    assert.equal(message.includes('Przygotuj i rozpocznij sprint'), role.can_manage);
    const controls = nodes(actions).filter((node) => ['a', 'button'].includes(node.type));
    assert.equal(controls[0].props.href, inactive.space.url + '?view=backlog');
    assert.equal(controls[0].props.children, 'Otwórz backlog');
    assert.equal(controls.length, role.can_edit ? 2 : 1);
    if (role.can_edit) assert.equal(controls[1].type, 'button');
  }
  for (const data of [board(), orderedView('board'), { ...inactive, view: 'list' }]) {
    const { context, actions } = toolbar(data);
    assert.equal(context, null);
    assert.equal(actions.type, 'button');
  }
});

test('a failed form request shows an error and permits retry without changing board cards', async () => {
  const app = harness(),
    url = app.initial.data.columns[1].create_item_url;
  app.controls.failure = new Error('Brak połączenia');
  app.buttons()[1].props.onClick();
  await flush();
  let tree = app.render();
  const alert = tree.find((node) => node.props?.role === 'alert');
  assert.ok(alert);
  assert.ok(alert.props.children.includes('Brak połączenia'));
  assert.equal(
    tree.some((node) => node.type === 'FormDialog'),
    false,
  );
  assert.deepEqual(
    tree.filter((node) => node.type === 'ItemCard').map((node) => node.props.item.id),
    [41],
  );
  assert.ok(app.buttons().every((button) => button.props['aria-disabled'] === false));
  app.controls.failure = null;
  app.buttons()[1].props.onClick();
  await flush();
  tree = app.render();
  assert.equal(
    tree.some((node) => node.props?.role === 'alert'),
    false,
  );
  assert.ok(tree.some((node) => node.type === 'FormDialog'));
  assert.deepEqual(
    app.requests.map((request) => request.url),
    [url, url],
  );
  assert.deepEqual(app.locations, []);
});

test('unexpected page responses do not open a modal and leave column creation available', async () => {
  const app = harness();
  app.controls.response = { type: 'space-detail', data: board() };
  app.buttons()[0].props.onClick();
  await flush();
  const tree = app.render();
  assert.equal(
    tree.some((node) => node.type === 'FormDialog'),
    false,
  );
  const alert = tree.find((node) => node.props?.role === 'alert');
  assert.ok(alert.props.children.includes('Nie udało się otworzyć formularza.'));
  assert.ok(app.buttons().every((button) => button.props['aria-disabled'] === false));
});

test('an in-flight form request blocks activation while keeping its trigger focusable', async () => {
  const app = harness();
  let resolve;
  app.controls.wait = new Promise((done) => (resolve = done));
  const buttons = app.buttons();
  buttons[0].props.onClick();
  assert.equal(app.requests.length, 1);
  app.document.activeElement = app.document.body;
  assert.ok(app.buttons().every((button) => button.props['aria-disabled'] === true));
  assert.ok(
    app.buttons().every((button) => button.props.disabled !== true),
    'native disabling would lose the trigger focus before the modal captures it',
  );
  buttons[0].props.onClick();
  buttons[1].props.onClick();
  assert.equal(app.requests.length, 1, 'the request guard also covers stale click handlers');
  resolve();
  await flush();
  assert.ok(app.buttons().every((button) => button.props['aria-disabled'] === false));
  assert.equal(app.render().filter((node) => node.type === 'FormDialog').length, 1);
  assert.equal(
    app.render().find((node) => node.type === 'FormDialog').props.returnFocus,
    app.trigger,
    'loading and ignored duplicate activations must preserve the original modal opener',
  );
});

test('a full column hides the WIP row and still prevents creation after filtering', async () => {
  const data = board();
  Object.assign(data.columns[0], { flow_stage: 'active', wip_limit: 2, wip_count: 2, count: 0 });
  const app = harness(data);
  assert.equal(
    app.render().some((node) => node.props.className === 'work-board-policy' && !node.props.hidden),
    false,
  );
  assert.equal(app.buttons()[0].props['aria-disabled'], true);
  app.buttons()[0].props.onClick();
  await flush();
  assert.equal(app.requests.length, 0);
  assert.equal(app.buttons()[1].props['aria-disabled'], false);
});

test('returning focus refreshes the board and pauses while a modal or request is active', async () => {
  const app = harness();
  app.render();
  const cleanup = app.activateEffects();
  app.controls.response = { type: 'space-detail', data: board() };
  app.controls.modalOpen = true;
  await app.focus();
  assert.equal(app.requests.length, 0);
  app.controls.modalOpen = false;
  let resolve;
  app.controls.wait = new Promise((done) => (resolve = done));
  const focused = app.focus();
  await app.focus();
  assert.equal(app.requests.length, 1, 'repeated focus cannot overlap a pending read');
  assert.equal(app.requests[0].url, app.initial.url);
  resolve();
  await focused;
  assert.equal(app.requests[0].body, undefined);
  assert.equal(
    app.render().some((node) => node.props?.role === 'alert'),
    false,
  );
  cleanup.forEach((close) => close?.());
  assert.equal(app.focus(), undefined, 'unmount removes the focus listener');
});

test('accepted navigation cancels a late filter update without altering the current history', async () => {
  const app = harness();
  const toolbar = app.render().find((node) => node.type === 'ItemToolbar');
  const cleanup = app.activateEffects();
  app.controls.response = { type: 'space-detail', data: board() };
  let resolve;
  app.controls.wait = new Promise((done) => (resolve = done));
  const refresh = toolbar.props.onFilterUrlChange(app.initial.url + '&priority=high');
  app.leave({ defaultPrevented: true });
  await Promise.resolve();
  assert.equal(
    app.requests[0].signal.aborted,
    false,
    'a canceled navigation leaves the request running',
  );
  app.leave({ defaultPrevented: false });
  await Promise.resolve();
  assert.equal(app.requests[0].signal.aborted, true);
  resolve();
  await refresh;
  assert.deepEqual(app.locations, []);
  cleanup.forEach((close) => close?.());
});
