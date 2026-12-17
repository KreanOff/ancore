import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/documents/DirectoryPage.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  plugins: [
    {
      name: 'directory-effects-boundary',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/use(Actions|Drag)$/ }, ({ path }) => ({
          path: `test:${path.slice(2)}`,
          external: true,
        }));
      },
    },
  ],
  write: false,
});
const require = createRequire(import.meta.url);
const baseUrl = '/workplaces/w_test/drive/';
const row = {
  id: '1',
  name: 'Materiały zespołu',
  row_kind: 'library',
  url: baseUrl + '?library=1',
  description: 'Pliki zespołu projektowego',
  date: '13.11.2026',
  datetime: '13.11.2026 10:00',
  size: '0 B',
  edit_url: '/workplaces/w_test/settings/?section=drives&drive=1',
  target: 'library:1',
  color: '#4285d4',
};
function data(extra = {}) {
  return {
    office: false,
    libraries: true,
    base_url: baseUrl,
    trash_view_url: baseUrl + '?view=trash',
    folder_url: baseUrl,
    library: null,
    folder: null,
    rows: [row],
    sidebar: [row],
    breadcrumbs: [],
    query: '',
    active_filters: 0,
    views: [
      {
        value: 'all',
        label: 'Wszystkie pliki',
        active: true,
        icon: 'files',
        url: baseUrl + '?view=all',
      },
    ],
    view: 'all',
    display: 'list',
    display_options: [],
    filter_params: {},
    filters: [],
    sort: 'name',
    sort_fields: [],
    operators: [],
    window: { count: 1, has_next: false, next_url: '' },
    sidebar_window: { count: 1, has_next: false, next_url: '' },
    create_url: baseUrl + 'libraries/create/',
    upload_url: baseUrl + 'upload/',
    folder_create_url: baseUrl + 'folders/create/',
    clear_url: baseUrl,
    modal: null,
    ...extra,
  };
}

function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  return typeof element === 'object' ? text(element.props?.children) : String(element);
}

// Render the pure shared shells and real Rows; action/drag effects are separate boundaries.
function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  if (!element.props) return [];
  if (element.type?.name === 'Dropdown' && typeof element.props.children === 'function')
    return [element, ...nodes(element.props.children(() => {}))];
  if (
    [
      'PageHeader',
      'SpaceHeader',
      'SpaceActions',
      'Toolbar',
      'ToolbarContents',
      'ToolbarListCount',
      'ToolbarSelectionActions',
      'Filters',
      'Rows',
      'RowIcon',
      'FileIcon',
      'FileName',
      'FolderIcon',
      'DriveIcon',
      'CatalogIcon',
      'EmptyState',
      'LoadMore',
      'OfficeSidebar',
    ].includes(element.type?.name)
  )
    return [element, ...nodes(element.type(element.props))];
  return [element, ...Object.values(element.props).flatMap(nodes)];
}

function toolbarGroup(app, mode) {
  return app
    .byClass('app-toolbar__actions')
    .find((node) => node.props[`data-toolbar-${mode}-actions`] !== undefined);
}

function toolbarCommands(app, mode) {
  return nodes(toolbarGroup(app, mode)).filter(
    (node) => node.type === 'button' || node.type === 'a',
  );
}

function selectionCommands(app, count = 1) {
  const [counter] = app.byClass('app-toolbar__list-count');
  const actions = toolbarGroup(app, 'selection');
  assert.equal(text(counter), `Zaznaczono (${count})`);
  assert.equal(counter.props['data-toolbar-selection-count'], '');
  assert.ok(app.all.indexOf(counter) < app.all.indexOf(actions));
  assert.equal(app.byClass('app-toolbar--switch-on-selection').length, 1);
  const commands = toolbarCommands(app, 'selection');
  assert.deepEqual(commands.map(text), ['Edytuj', 'Usuń']);
  assert.ok(commands.every((command) => command.props.className === 'tasks-filter-button'));
  assert.deepEqual(
    commands.map((command) => nodes(command).find((node) => node.type?.name === 'Icon').props.name),
    ['pencil', 'trash-2'],
  );
  return commands;
}

function harness(initialData, readOnly = false) {
  const opened = [],
    acted = [],
    requests = [],
    confirmations = [],
    toggles = [],
    focused = [],
    selectors = [],
    states = [],
    refs = [],
    timers = new Set(),
    effects = [],
    layoutEffects = [];
  let expanded = false,
    stateIndex = 0,
    refIndex = 0,
    all;
  const react = {
    ...require('react'),
    useState(initial) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [
        states[index],
        (value) => {
          states[index] = typeof value === 'function' ? value(states[index]) : value;
        },
      ];
    },
    useRef(current) {
      const index = refIndex++;
      if (!(index in refs)) refs[index] = { current };
      return refs[index];
    },
    useCallback: (callback) => callback,
    useEffect: (effect, dependencies) => effects.push({ effect, dependencies }),
    useLayoutEffect: (effect) => layoutEffects.push(effect),
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require(name) {
      if (name === 'react') return react;
      if (name === 'test:useActions')
        return {
          useActions: () => ({
            busy: false,
            error: '',
            modal: null,
            open: (...args) => opened.push(args),
            act: (...args) => acted.push(args),
          }),
        };
      if (name === 'test:useDrag')
        return {
          useDrag: () => ({
            dragged: null,
            drop: null,
            handlers: {},
            overlay: null,
          }),
        };
      return require(name);
    },
    document: {
      body: { dataset: { documentIcons: '/static/img/documents/marathon.svg' } },
      querySelector(selector) {
        selectors.push(selector);
        if (expanded && selector === '#office-quick-create .office-create-card') {
          const section = all.find((node) => node.props.id === 'office-quick-create');
          const first = nodes(section).find((node) =>
            node.props.className?.split(' ').includes('office-create-card'),
          );
          return first ? { focus: () => focused.push(first) } : null;
        }
        return !expanded && selector === '[data-right-sidebar-toggle][aria-expanded="false"]'
          ? {
              click() {
                toggles.push(true);
                expanded = true;
              },
            }
          : null;
      },
    },
    requestAnimationFrame: (callback) => callback(),
    setTimeout(callback, delay) {
      const timer = { callback, delay };
      timers.add(timer);
      return timer;
    },
    clearTimeout: (timer) => timers.delete(timer),
    window: { showConfirmModal: (options) => confirmations.push(options) },
    location: { origin: 'https://ancore.test' },
    fetch(url, options) {
      const request = new URL(url, 'https://ancore.test');
      requests.push({
        url: new URL(request.searchParams.get('url'), request),
        signal: options.signal,
      });
      return new Promise(() => {});
    },
    URL,
    URLSearchParams,
    AbortController,
    AbortSignal,
    Error,
  });
  function render() {
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    const tree = module.exports.default({
      initial: {
        data: initialData,
        title: initialData.office ? 'Dokumenty' : 'Dysk',
        api_url: '/api/v1/page/',
        read_only: readOnly,
      },
      csrfToken: 'csrf',
    });
    all = nodes(tree);
    layoutEffects.splice(0).forEach((effect) => effect());
  }
  render();
  return {
    get all() {
      return all;
    },
    opened,
    acted,
    requests,
    confirmations,
    render,
    toggles,
    focused,
    selectors,
    timers,
    searchEffect: () => {
      const value = all.find((node) => node.type === 'input' && node.props.type === 'search').props
        .value;
      return effects
        .find(({ dependencies }) => dependencies?.length === 1 && dependencies[0] === value)
        .effect();
    },
    components: (name) => all.filter((node) => node.type?.name === name),
    byClass: (name) => all.filter((node) => (node.props.className || '').split(' ').includes(name)),
    buttons: (label) => all.filter((node) => node.type === 'button' && text(node) === label),
  };
}

test('drive index renders the shared data table and keeps sidebar and creation actions', () => {
  const initialData = data();
  const app = harness(initialData);
  const table = app.byClass('app-data-table').find((node) => node.type === 'table');
  assert.ok(table);
  assert.equal(table.props['aria-label'], 'Lista dysków');
  assert.deepEqual(
    app.all
      .filter((node) => node.type === 'th')
      .map((node) => text(node).trim())
      .filter(Boolean),
    ['Dysk', 'Zmodyfikowano', 'Opis'],
  );
  const link = app.all.find((node) => node.type === 'a' && node.props.href === row.url);
  assert.equal(text(link), row.name);
  assert.match(text(table), /13\.11\.2026/);
  assert.match(text(table), /Pliki zespołu projektowego/);
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Dyski (1)');
  assert.equal(app.components('ToolbarFilterPanel')[0].props.label, 'Filtrowanie dysków');
  const driveIcon = app.byClass('documents-drive-icon').find((node) => node.type === 'svg');
  assert.equal(
    driveIcon.props.children.props.href,
    '/static/img/documents/marathon.svg#hard-drive',
  );
  assert.equal(driveIcon.props.style['--documents-icon-color'], row.color);
  assert.equal(app.components('ToolbarFieldSort').length, 1);
  assert.equal(app.byClass('app-toolbar__search').length, 1);
  assert.ok(app.all.some((node) => node.props['aria-label'] === 'Szukaj dysków'));
  assert.deepEqual(toolbarCommands(app, 'normal').map(text), ['Nowy dysk']);
  assert.ok(
    app.all.indexOf(toolbarGroup(app, 'normal')) >
      app.all.indexOf(app.byClass('app-toolbar__search')[0]),
  );
  const [header] = app.byClass('tasks-titlebar-actions');
  assert.equal(text(header), 'KoszWybierz dysk');
  assert.equal(
    nodes(header).find((node) => node.type === 'a').props.href,
    initialData.trash_view_url,
  );
  assert.equal(app.byClass('tasks-row-checkbox').length, 2);
  assert.equal(app.byClass('documents-grid--libraries').length, 0);
  assert.equal(app.components('Sidebar').length, 1);
  assert.equal(app.components('Sidebar')[0].props.data, initialData);
  assert.equal(app.components('EmptyState').length, 0);

  const chooser = app.buttons('Wybierz dysk');
  assert.equal(chooser.length, 1);
  chooser[0].props.onClick();
  chooser[0].props.onClick();
  assert.equal(app.toggles.length, 1);
  assert.ok(
    app.selectors.every(
      (selector) => selector === '[data-right-sidebar-toggle][aria-expanded="false"]',
    ),
  );
  const [create] = toolbarCommands(app, 'normal');
  create.props.onClick({ currentTarget: create });
  assert.equal(app.opened.length, 1);
  assert.equal(app.opened[0][0], initialData.create_url);
  assert.equal(app.opened[0][1].length, 0);
  assert.equal(app.opened[0][2], create);
});

test('drive checkboxes switch the shared toolbar and enable commands for one manageable drive', () => {
  const origin = '?from_catalog=1&limit=25';
  const manageable = {
    ...row,
    delete_url: baseUrl + 'libraries/1/delete/' + origin,
  };
  const second = {
    ...row,
    id: '2',
    name: 'Archiwum',
    url: baseUrl + '?library=2',
    edit_url: '',
    delete_url: '',
  };
  const app = harness(data({ rows: [manageable, second], window: { count: 25 } }));
  const allLabel = 'Zaznacz wszystkie wczytane dyski';
  const rowLabel = `Zaznacz dysk ${row.name}`;
  const secondLabel = `Zaznacz dysk ${second.name}`;
  const checkbox = (label) =>
    app.byClass('tasks-row-checkbox').find((node) => node.props['aria-label'] === label);
  const headerInput = { indeterminate: false };
  app.components('Rows')[0].props.allRef.current = headerInput;

  assert.equal(checkbox(allLabel).props.checked, false);
  checkbox(rowLabel).props.onChange({ target: { checked: true } });
  app.render();
  assert.equal(checkbox(rowLabel).props.checked, true);
  assert.equal(checkbox(secondLabel).props.checked, false);
  assert.equal(checkbox(allLabel).props.checked, false);
  assert.equal(headerInput.indeterminate, true);
  assert.equal(app.byClass('checked').length, 1);
  const [edit, remove] = selectionCommands(app);
  assert.deepEqual(toolbarCommands(app, 'normal').map(text), ['Nowy dysk']);
  assert.equal(app.byClass('app-toolbar__controls').length, 1);
  assert.equal(app.byClass('app-toolbar__search').length, 1);
  assert.equal(edit.props.href, manageable.edit_url);
  assert.equal(edit.props['aria-haspopup'], undefined);
  assert.equal(app.opened.length, 0);
  remove.props.onClick();
  assert.equal(app.acted.length, 0);
  const confirmation = app.confirmations[0];
  assert.equal(confirmation.title, 'Usuń dysk');
  assert.match(confirmation.messageText, /Materiały zespołu/);
  confirmation.onConfirm();
  assert.equal(app.acted.length, 1);
  assert.equal(app.acted[0][0], manageable.delete_url);
  assert.deepEqual(Object.keys(app.acted[0][1]), []);

  checkbox(allLabel).props.onChange({ target: { checked: true } });
  app.render();
  assert.equal(checkbox(allLabel).props.checked, true);
  assert.equal(checkbox(secondLabel).props.checked, true);
  assert.equal(headerInput.indeterminate, false);
  assert.ok(selectionCommands(app, 2).every((command) => command.props.disabled));

  checkbox(allLabel).props.onChange({ target: { checked: false } });
  app.render();
  assert.equal(checkbox(rowLabel).props.checked, false);
  assert.equal(checkbox(secondLabel).props.checked, false);
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Dyski (25)');
  assert.equal(
    app.byClass('app-toolbar__list-count')[0].props['data-toolbar-selection-count'],
    undefined,
  );
  assert.deepEqual(toolbarCommands(app, 'normal').map(text), ['Nowy dysk']);
  assert.equal(app.byClass('app-toolbar__controls').length, 1);
  assert.equal(app.byClass('app-toolbar__search').length, 1);

  checkbox(secondLabel).props.onChange({ target: { checked: true } });
  app.render();
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Zaznaczono (1)');
  assert.equal(app.buttons('Edytuj')[0].props.disabled, true);
  assert.equal(app.buttons('Usuń')[0].props.disabled, true);
});

test('selecting a Space drive disables removal and links to settings only where authorized', () => {
  const settings = '/workplaces/w_test/settings/?section=spaces&space=kanban';
  for (const settingsUrl of [settings, '']) {
    const app = harness(
      data({
        rows: [{ ...row, space_linked: true, space_settings_url: settingsUrl, edit_url: '' }],
      }),
    );
    app.byClass('tasks-row-checkbox')[1].props.onChange({ target: { checked: true } });
    app.render();
    const [hint] = app.byClass('app-toolbar__summary');
    assert.match(text(hint), /Dysk należy do przestrzeni\./);
    const [edit, remove] = selectionCommands(app);
    assert.equal(edit.props.href, settingsUrl || undefined);
    assert.equal(remove.props.disabled, true);
    assert.equal(remove.props['aria-describedby'], 'documents-linked-drive-hint');
    assert.equal(hint.props.id, remove.props['aria-describedby']);
    assert.ok(app.all.indexOf(hint) < app.all.indexOf(toolbarGroup(app, 'selection')));
    assert.equal(app.confirmations.length, 0);
  }
});

test('drive index exposes a load-more action for the main table window', () => {
  const initialData = data({
    rows: Array.from({ length: 20 }, (_, index) => ({ ...row, id: String(index + 1) })),
    window: { count: 25, end: 20, has_next: true, next_url: baseUrl + '?limit=25' },
  });
  const app = harness(initialData);
  const more = app.components('LoadMore')[0];
  assert.ok(more);
  assert.equal(more.props.loaded, 20);
  assert.equal(more.props.total, 25);
  assert.equal(more.props.hasMore, true);
  assert.equal(more.props.label, 'Dyski na liście');
  assert.equal(app.components('Sidebar')[0].props.data.sidebar, initialData.sidebar);
});

test('empty Workspace retains the shared first-drive state and toolbar creation action', () => {
  const initialData = data({
    rows: [],
    sidebar: [],
    window: { count: 0, has_next: false, next_url: '' },
    sidebar_window: { count: 0, has_next: false, next_url: '' },
  });
  const app = harness(initialData);
  assert.equal(app.components('EmptyState')[0].props.title, 'Utwórz pierwszy dysk');
  assert.equal(app.byClass('tasks-empty-state__illustration--drives').length, 1);
  assert.equal(
    app.components('EmptyState')[0].props.description,
    'Dysk to osobne miejsce na foldery i pliki, np. dla projektu lub działu.',
  );
  assert.equal(app.buttons('Wybierz dysk').length, 0);
  assert.equal(app.byClass('app-data-table').length, 0);
  assert.equal(app.byClass('tasks-row-checkbox').length, 0);
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Dyski (0)');
  assert.deepEqual(toolbarCommands(app, 'normal').map(text), ['Nowy dysk']);
  app.buttons('Nowy dysk')[0].props.onClick();
  assert.equal(app.opened[0][0], initialData.create_url);
  assert.equal(app.components('Sidebar').length, 1);
});

test('drive search with no matches keeps the sidebar and shows the search empty state', () => {
  const initialData = data({
    query: 'Brak wyników',
    rows: [],
    window: { count: 0, has_next: false, next_url: '' },
  });
  const app = harness(initialData);
  assert.equal(app.components('EmptyState')[0].props.title, 'Brak pasujących dysków');
  assert.equal(app.byClass('tasks-empty-state--text-only').length, 1);
  assert.equal(app.byClass('tasks-empty-state__illustration').length, 0);
  assert.equal(app.byClass('app-data-table').length, 0);
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Dyski (0)');
  assert.equal(app.components('Sidebar')[0].props.data.sidebar, initialData.sidebar);
  assert.equal(
    app.all.find((node) => node.props['aria-label'] === 'Szukaj dysków').props.value,
    initialData.query,
  );
});

test('empty catalogs and trash keep illustrations only without search or filters and respect write access', () => {
  for (const options of [
    { libraries: true, sidebar: [], sidebar_window: { count: 0 } },
    { libraries: false, library: row, can_write: false },
    { libraries: false, office: true },
    { libraries: false, view: 'trash' },
    { libraries: false, office: true, view: 'trash' },
  ]) {
    const empty = data({ ...options, rows: [], window: { count: 0 } });
    const app = harness(empty, !options.library);
    assert.equal(app.byClass('tasks-empty-state__illustration').length, 1);
    const state = app.components('EmptyState')[0].props;
    assert.doesNotMatch(state.title + state.description, /utwórz|twórz dokumenty|prześlij/i);
    if (options.view === 'trash') assert.equal(state.title, 'Kosz jest pusty');
    for (const filter of [{ query: 'Brak' }, { active_filters: 1 }]) {
      const filtered = harness({ ...empty, ...filter }, true);
      assert.equal(filtered.byClass('tasks-empty-state--text-only').length, 1);
      assert.equal(filtered.byClass('tasks-empty-state__illustration').length, 0);
    }
  }
});

test('read-only drive index allows choosing a drive without creation controls', () => {
  const app = harness(
    data({ rows: [{ ...row, delete_url: baseUrl + 'libraries/1/delete/' }] }),
    true,
  );
  assert.equal(app.buttons('Nowy dysk').length, 0);
  assert.equal(toolbarGroup(app, 'normal'), undefined);
  assert.equal(app.components('Sidebar')[0].props.readOnly, true);
  assert.ok(app.all.some((node) => node.type === 'a' && node.props.href === row.url));
  assert.equal(app.byClass('tasks-row-checkbox').length, 2);
  app.byClass('tasks-row-checkbox')[1].props.onChange({ target: { checked: true } });
  app.render();
  assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Zaznaczono (1)');
  assert.equal(app.buttons('Edytuj')[0].props.disabled, true);
  assert.equal(app.buttons('Usuń')[0].props.disabled, true);
  app.buttons('Wybierz dysk')[0].props.onClick();
  assert.equal(app.toggles.length, 1);
  assert.equal(app.opened.length, 0);
});

test('Drive and Office keep the display name and its extension in lists and tiles', () => {
  const file = {
    ...row,
    row_kind: 'document',
    name: 'Oferta 2.0.PDF',
    filename: 'oryginał.pdf',
    extension: 'PDF',
    variant: 'pdf',
  };
  for (const office of [false, true]) {
    for (const display of ['list', 'grid']) {
      const app = harness(data({ office, display, libraries: false, rows: [file] }));
      const [label] = app.byClass('app-file-name');
      assert.equal(text(label), file.name);
      assert.equal(text(app.byClass('app-file-name__extension')[0]), '.PDF');
      const link = app.all.find((node) => node.type === 'a' && node.props.href === file.url);
      assert.equal(link.props['aria-label'], file.name);
    }
  }
});

test('chosen drive retains its file rows, toolbar, navigation and upload/folder actions', () => {
  const file = {
    ...row,
    id: 'folder:7',
    name: 'Dokumentacja',
    row_kind: 'folder',
    target: 'folder:7',
    url: baseUrl + '?folder=7',
  };
  const initialData = data({
    libraries: false,
    library: row,
    library_sharing_url: baseUrl + 'sharing/',
    rows: [file],
    window: { count: 25, has_next: true, next_url: '?limit=40' },
    breadcrumbs: [{ name: row.name, target: row.target, url: row.url }],
  });
  const app = harness(initialData);
  assert.equal(app.components('Rows').length, 1);
  assert.equal(app.components('Toolbar').length, 1);
  assert.equal(app.components('Toolbar')[0].props.listType, 'Pliki i foldery');
  assert.equal(app.components('Toolbar')[0].props.listCount, 25);
  assert.equal(app.components('Sidebar').length, 1);
  assert.equal(app.buttons('Wybierz dysk').length, 0);
  const items = app.all.filter((node) => node.props.role === 'menuitem');
  assert.deepEqual(items.map(text), ['Ustawienia dysku', 'Udostępnienia dysku']);
  assert.deepEqual(
    items.map((item) => item.props.href),
    [row.edit_url, initialData.library_sharing_url],
  );
  const link = app.all.find((node) => node.type === 'a' && node.props.href === file.url);
  assert.ok(link);
  assert.equal(text(link), file.name);
  assert.equal(app.components('CatalogIcon')[0].props.symbol, 'folder');
  const withFiles = harness({ ...initialData, rows: [{ ...file, has_files: true }] });
  assert.equal(withFiles.components('CatalogIcon')[0].props.symbol, 'folder-open');
  const commands = toolbarCommands(app, 'normal');
  assert.deepEqual(commands.map(text), ['Prześlij pliki', 'Nowy folder']);
  for (const command of commands) command.props.onClick({ currentTarget: command });
  assert.ok(app.opened.every(([, , trigger], index) => trigger === commands[index]));
  assert.deepEqual(
    app.opened.map(([url]) => url),
    [initialData.upload_url, initialData.folder_create_url],
  );
});

test('a Space folder keeps the Documents tab and hides write actions from observers', () => {
  const directory = '/workplaces/w_test/space/team/?view=documents';
  const initialData = data({
    libraries: false,
    library: { ...row, edit_url: '' },
    library_sharing_url: baseUrl + 'sharing/',
    folder: { id: '7', name: 'Specyfikacje' },
    rows: [{ ...row, row_kind: 'document', trash_url: baseUrl + 'file/trash/' }],
    directory_url: directory,
    space: {
      id: 8,
      name: 'Przestrzeń zespołu',
      settings_url: '/workplaces/w_test/settings/?section=spaces&space=team',
      avatar: {},
      navigation: [{ key: 'documents', label: 'Dokumenty', icon: 'files', url: directory }],
    },
    breadcrumbs: [
      { name: row.name, target: row.target, url: directory },
      { name: 'Specyfikacje', target: 'folder:7', url: directory + '&folder=7' },
    ],
  });
  const writable = harness(initialData);
  assert.equal(writable.components('SpaceHeader')[0].props.currentView, 'documents');
  assert.equal(writable.components('Sidebar').length, 0);
  assert.equal(writable.buttons('Prześlij pliki').length, 1);
  assert.equal(writable.buttons('Nowy folder').length, 1);
  assert.deepEqual(toolbarCommands(writable, 'normal').map(text), [
    'Prześlij pliki',
    'Nowy folder',
  ]);
  const observer = harness({ ...initialData, can_write: false });
  assert.equal(observer.buttons('Prześlij pliki').length, 0);
  assert.equal(observer.buttons('Nowy folder').length, 0);
  const breadcrumbs = observer.all.find((node) => node.props['aria-label'] === 'Ścieżka folderu');
  assert.ok(breadcrumbs);
  const rootLink = nodes(breadcrumbs).find((node) => node.type === 'a');
  assert.equal(rootLink.props.href, directory);
  assert.equal(rootLink.props['data-doc-target'], undefined);
  for (const app of [writable, observer]) {
    app.byClass('tasks-row-checkbox')[1].props.onChange();
    app.render();
    for (const command of selectionCommands(app)) {
      assert.equal(command.props.disabled, app === observer);
    }
  }
  const trash = harness({
    ...initialData,
    view: 'trash',
    directory_url: directory + '&document_view=trash',
    folder_url: directory + '&folder=7',
    rows: [],
    active_filters: 1,
    query: 'stare',
    clear_url: directory + '&document_view=trash&folder=7',
  });
  for (const app of [writable, observer, trash]) {
    const [header] = app.byClass('tasks-titlebar-actions');
    const actions = nodes(header);
    const menus = actions.filter((node) => node.type?.name === 'Dropdown');
    assert.equal(menus.length, 1);
    assert.equal(menus[0].props.label, 'Opcje przestrzeni: Przestrzeń zespołu');
    assert.equal(text(header), app === trash ? 'Wróć' : 'Kosz');
    const commands = actions.filter((node) =>
      node.props.className?.includes('tasks-project-menu-button'),
    );
    assert.deepEqual(commands.map(text), [
      'Dodaj do oznaczonych gwiazdką',
      'Ustawienia przestrzeni',
      'Udostępnienia dysku',
    ]);
    assert.equal(commands[1].props.href, initialData.space.settings_url);
    assert.equal(commands[2].props.href, initialData.library_sharing_url);
  }
  const clear = trash.all.find(
    (node) => node.type === 'a' && text(node) === 'Wyczyść wyszukiwanie i filtry',
  );
  assert.equal(clear.props.href, directory + '&document_view=trash&folder=7');
  trash.searchEffect();
  const input = trash.all.find((node) => node.props.type === 'search');
  input.props.onChange({ target: { value: 'nowe' } });
  trash.render();
  trash.searchEffect();
  const [delayed] = trash.timers;
  delayed.callback();
  assert.equal(trash.requests.length, 1);
  const { searchParams } = trash.requests[0].url;
  assert.equal(searchParams.get('view'), 'documents');
  assert.equal(searchParams.get('document_view'), 'trash');
  assert.equal(searchParams.get('folder'), '7');
  assert.equal(searchParams.get('q'), 'nowe');
});

test('Drive and Office toolbars keep filter, sort and search without layout or view controls', () => {
  const displayOptions = [
    { label: 'Lista', icon: 'list', active: true, url: '?display=list' },
    { label: 'Kafelki', icon: 'layout-grid', active: false, url: '?display=grid' },
  ];
  const file = {
    ...row,
    row_kind: 'document',
    name: 'Procedura',
    edit_url: baseUrl + 'file/',
    trash_url: baseUrl + 'file/trash/',
  };
  const document = { ...file, edit_url: '/office/file/', trash_url: '/office/file/trash/' };
  const drive = harness(
    data({ libraries: false, library: row, display_options: displayOptions, rows: [file] }),
  );
  const office = harness(
    data({
      office: true,
      libraries: false,
      base_url: '/office/',
      rows: [document],
      display_options: displayOptions,
      views: [
        {
          value: 'all',
          label: 'Wszystkie dokumenty',
          active: true,
          icon: 'files',
          url: '/office/?view=all',
        },
      ],
    }),
  );

  for (const [app, searchLabel, item] of [
    [drive, 'Szukaj na dysku', file],
    [office, 'Szukaj dokumentów', document],
  ]) {
    assert.equal(app.byClass('documents-display-switch').length, 0);
    assert.equal(app.byClass('documents-view-selector').length, 0);
    assert.equal(app.components('ToolbarFilterPanel').length, 1);
    assert.equal(app.components('ToolbarFieldSort').length, 1);
    assert.ok(
      app.all.some((node) => node.type === 'input' && node.props['aria-label'] === searchLabel),
    );

    app.byClass('tasks-row-checkbox')[1].props.onChange();
    app.render();
    const [edit, remove] = selectionCommands(app);
    assert.equal(edit.props.disabled, false);
    assert.equal(remove.props.disabled, false);
    edit.props.onClick({ currentTarget: edit });
    assert.equal(app.opened[0][0], item.edit_url);
    remove.props.onClick();
    assert.equal(app.acted.length, 0);
    app.confirmations[0].onConfirm();
    assert.equal(app.acted[0][0], item.trash_url);
  }
});

test('Drive and Office selection keeps both commands disabled for read-only files', () => {
  const file = { ...row, row_kind: 'document', trash_url: baseUrl + 'file/trash/' };
  for (const office of [false, true]) {
    const directory = data({ libraries: false, office, rows: [file] });
    for (const app of [
      harness({ ...directory, rows: [{ ...file, can_write: false }] }),
      harness(directory, true),
    ]) {
      app.byClass('tasks-row-checkbox')[1].props.onChange();
      app.render();
      assert.ok(selectionCommands(app).every((command) => command.props.disabled));
      assert.equal(app.opened.length, 0);
      assert.equal(app.confirmations.length, 0);
    }
  }
});

test('Drive and Office trash restores one writable file in either display, preserving the return scope', () => {
  for (const office of [false, true]) {
    for (const display of ['list', 'grid']) {
      const base = office ? '/office/' : baseUrl;
      const item = {
        ...row,
        name: 'Oferta.txt',
        row_kind: 'document',
        restore_url: base + 'a/restore/',
        deleted: '14.11.2026',
        url: '',
      };
      const directory = data({
        office,
        display,
        view: 'trash',
        libraries: false,
        rows: [item],
        folder_url: base,
        return_values: office
          ? { return_query: 'view=trash' }
          : { view: 'trash', scope: 'workspace' },
      });
      const app = harness(directory);
      const back = nodes(app.byClass('tasks-titlebar-actions')[0]).find(
        (node) => node.type === 'a' && text(node) === 'Wróć',
      );
      assert.equal(back.props.href, base);
      assert.ok(app.all.some((node) => node.props['aria-label'] === 'Szukaj w koszu'));
      assert.equal(toolbarGroup(app, 'normal'), undefined);
      assert.equal(app.buttons('Usuń').length, 0);
      assert.equal(app.buttons('Edytuj').length, 0);
      const date = app.all.filter((node) => ['span', 'td', 'div'].includes(node.type)).map(text);
      assert.ok(
        date.some((value) => value === item.deleted || value === 'Usunięto ' + item.deleted),
      );
      assert.ok(!date.some((value) => value === item.date));
      const box = app.byClass('tasks-row-checkbox').at(-1);
      assert.match(box.props['aria-label'], /Oferta.txt/);
      box.props.onChange();
      app.render();
      const [restore] = toolbarCommands(app, 'selection');
      assert.equal(text(restore), 'Przywróć');
      assert.equal(restore.props.disabled, false);
      restore.props.onClick();
      assert.deepEqual(app.acted, [[item.restore_url, directory.return_values]]);
      app.buttons('Odznacz wszystko')[0].props.onClick();
      app.render();
      assert.equal(text(app.byClass('app-toolbar__list-count')[0]), 'Kosz (1)');

      for (const blocked of [
        harness(directory, true),
        harness({ ...directory, rows: [{ ...item, can_write: false }] }),
        harness({ ...directory, rows: [{ ...item, restore_url: '' }] }),
        harness({ ...directory, rows: [item, { ...item, id: '2' }] }),
      ]) {
        for (const checkbox of blocked
          .byClass('tasks-row-checkbox')
          .filter((box) => box.props['aria-label'].includes(item.name))) {
          checkbox.props.onChange();
        }
        blocked.render();
        const [button] = toolbarCommands(blocked, 'selection');
        assert.equal(button.props.disabled, true);
        assert.ok(
          blocked
            .byClass('app-toolbar__summary')
            .some((node) =>
              /Nie masz uprawnień|Aby przywrócić, zaznacz jedną pozycję/.test(text(node)),
            ),
        );
        button.props.onClick();
        assert.equal(blocked.acted.length, 0);
      }
    }
  }
});

test('document search debounces for 300 ms and Enter cancels the queued request', () => {
  const app = harness(data({ office: true, libraries: false, query: 'stare' }));
  app.searchEffect();
  assert.equal(app.timers.size, 0);
  assert.equal(
    app.all.some((node) => node.type === 'a' && text(node) === 'Wyczyść wyszukiwanie i filtry'),
    false,
  );
  assert.equal(
    nodes(app.byClass('app-toolbar__search-body')[0]).some((node) =>
      ['button', 'a'].includes(node.type),
    ),
    false,
  );
  const search = app.all.find((node) => node.type === 'input' && node.props.type === 'search');
  search.props.onChange({ target: { value: 'nowe' } });
  app.render();
  app.searchEffect();
  assert.equal([...app.timers][0].delay, 300);
  assert.equal(app.requests.length, 0);
  app.all.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(app.timers.size, 0);
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].url.searchParams.get('q'), 'nowe');
});

test('successive filter and sort requests keep the newest choices and directory scope', () => {
  const app = harness(
    data({
      libraries: false,
      base_url: '/documents/',
      directory_url: '/documents/?sidebar_library_limit=40',
      library: row,
      folder: { id: 'folder-id', name: 'Pliki' },
      query: 'Sprawozdanie',
      display: 'grid',
      view: 'starred',
      filter_params: { starred: 'yes', name: 'Raport', name_op: 'starts_with' },
      filters: [
        {
          param: 'starred',
          label: 'Gwiazdka',
          kind: 'choice',
          value: 'yes',
          active: true,
          options: [{ value: 'yes', label: 'Oznaczone gwiazdką' }],
        },
      ],
      sort: 'updated_desc',
      sort_fields: [
        { value: 'updated', label: 'Zmodyfikowano' },
        { value: 'name', label: 'Nazwa' },
      ],
    }),
  );

  app.components('ToolbarQueryValues')[0].props.onSelect('');
  app.components('ToolbarFieldSort')[0].props.onChange('name', 'desc');
  app.render();
  const sort = app.components('ToolbarFieldSort')[0];
  assert.equal(sort.props.field, 'name');
  assert.equal(sort.props.direction, 'desc');
  sort.props.onChange('name', 'asc');

  assert.equal(app.requests.length, 3);
  assert.equal(app.requests[0].signal.aborted, true);
  assert.equal(app.requests[1].signal.aborted, true);
  const latest = app.requests[2].url;
  assert.equal(latest.pathname, '/documents/');
  assert.deepEqual(Object.fromEntries(latest.searchParams), {
    name: 'Raport',
    name_op: 'starts_with',
    sort: 'name_asc',
    display: 'grid',
    view: 'starred',
    library: '1',
    folder: 'folder-id',
    q: 'Sprawozdanie',
    sidebar_library_limit: '40',
  });
});

test('Office toolbar opens the creation panel and focuses its first option even when already open', () => {
  const initialData = data({
    office: true,
    libraries: false,
    rows: [],
    sidebar: [],
    window: { count: 0, has_next: false, next_url: '' },
  });
  const app = harness(initialData);
  const [create] = toolbarCommands(app, 'normal');
  assert.equal(text(create), 'Utwórz dokument');
  assert.equal(create.props['aria-controls'], app.byClass('office-quick-create')[0].props.id);
  const [first] = app.byClass('office-create-card');
  assert.equal(first.props['aria-label'], 'Utwórz plik: Dokument');
  for (let click = 1; click <= 2; click++) {
    create.props.onClick();
    assert.equal(app.toggles.length, 1);
    assert.equal(app.focused.length, click);
    assert.equal(app.focused.at(-1), first);
    assert.equal(app.opened.length, 0);
  }
  for (const blocked of [
    harness(initialData, true),
    harness({ ...initialData, can_write: false }),
    harness({ ...initialData, view: 'trash' }),
  ]) {
    assert.equal(toolbarGroup(blocked, 'normal'), undefined);
    assert.equal(blocked.buttons('Utwórz dokument').length, 0);
    assert.equal(blocked.byClass('office-create-card').length, 0);
  }
});

test('Office places recent files below creation actions in the shared sidebar', () => {
  const document = {
    ...row,
    id: 'doc:1',
    name: 'Notatka',
    row_kind: 'document',
    variant: 'word',
    url: '/office/doc/1/',
  };
  const preview = {
    id: 'upload:1',
    name: 'Przesłana notatka',
    variant: 'text',
    url: '/office/1/preview/',
    preview: true,
  };
  const workbook = {
    id: 'workbook:1',
    name: 'Arkusz',
    variant: 'excel',
    url: '/office/2/editor/',
    full_editor: true,
  };
  const initialData = data({
    office: true,
    libraries: false,
    rows: [document],
    sidebar: [],
    base_url: '/office/',
    create_url: '/office/create/',
    upload_url: '/office/upload/',
    recent_documents: [preview, workbook],
  });
  const app = harness(initialData);
  assert.equal(app.components('Rows').length, 1);
  assert.equal(app.components('Toolbar').length, 1);
  assert.equal(app.components('Sidebar').length, 0);
  assert.equal(app.buttons('Wybierz dysk').length, 0);
  assert.ok(app.all.some((node) => node.type === 'a' && node.props.href === document.url));
  const [sidebar] = app.components('RightSidebarContent');
  const sections = nodes(sidebar.props.children).filter((node) => node.type === 'section');
  assert.deepEqual(
    sections.map((section) => section.props.className),
    ['office-quick-create', 'office-recent-documents'],
  );
  const cards = nodes(sections[0]).filter((node) => node.type === 'button');
  assert.deepEqual(
    cards.map((card) => {
      const icon = nodes(card).find((node) => node.type === 'use' || node.type?.name === 'Icon');
      return icon.props.href?.split('#')[1] ?? icon.props.name;
    }),
    ['word', 'cell', 'slide', 'pdf', 'form', 'board', 'cloud-upload'],
  );
  assert.equal(app.byClass('documents-type-icon--word')[0].props.symbol, 'word');
  assert.equal(app.byClass('documents-type-icon--excel')[0].props.symbol, 'excel');
  const trigger = {};
  for (const card of cards) card.props.onClick({ currentTarget: trigger });
  assert.deepEqual(
    app.opened.map(([url]) => url),
    ['word', 'cell', 'slide', 'pdf', 'form', 'board']
      .map((kind) => '/office/create/?type=' + kind)
      .concat('/office/upload/'),
  );
  assert.ok(app.opened.every(([, , source]) => source === trigger));
  const [previewLink, editorLink] = nodes(sections[1]).filter((node) => node.type === 'a');
  assert.equal(previewLink.props.href, preview.url);
  let prevented = false;
  previewLink.props.onClick({ currentTarget: trigger, preventDefault: () => (prevented = true) });
  assert.ok(prevented);
  assert.equal(app.opened.at(-1)[0], preview.url);
  assert.equal(app.opened.at(-1)[2], trigger);
  assert.equal(editorLink.props.href, workbook.url);
  assert.equal(editorLink.props.target, '_blank');
  const readOnly = harness(initialData, true);
  assert.equal(readOnly.components('RightSidebarContent').length, 1);
  assert.equal(readOnly.byClass('office-create-card').length, 0);
  assert.equal(readOnly.byClass('office-recent-documents').length, 1);
  assert.equal(readOnly.components('Rows').length, 1);
  assert.equal(readOnly.components('Toolbar').length, 1);
  assert.equal(
    harness({ ...initialData, view: 'trash' }).components('RightSidebarContent').length,
    0,
  );
});
