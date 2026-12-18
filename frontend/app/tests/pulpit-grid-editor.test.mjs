import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/pulpits/DetailPage.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  plugins: [
    {
      name: 'page-boundaries',
      setup(build) {
        build.onResolve(
          { filter: /(?:\/shared\/(?:page|useDirtyGuard|usePageActions)|\/autoRefresh)$/ },
          ({ path }) => ({ path: `test:${path.split('/').at(-1)}`, external: true }),
        );
      },
    },
  ],
  write: false,
});
const require = createRequire(import.meta.url);
const plain = (value) => JSON.parse(JSON.stringify(value));
const flush = () => new Promise((resolve) => setImmediate(resolve));
const savedWidgets = [{ id: '41', x: 0, y: 0, w: 6, h: 8 }];
function data(values = {}) {
  return {
    dashboard: {
      name: 'Pulpit',
      url: '/dashboards/pulpit/',
      editable: true,
      description: '',
      emoji: 'layout-dashboard',
      refresh_interval: 60,
    },
    grid: { widgets: savedWidgets, revision: 4, save_url: '/dashboards/pulpit/grid/', columns: 12 },
    editing: false,
    editor_url: '/dashboards/pulpit/gadgets/',
    columns: [
      [
        {
          id: 41,
          label: 'Postęp pracy',
          icon: 'chart-no-axes-combined',
          edit_url: '/gadgets/41/edit/',
        },
      ],
    ],
    gadget_catalog: [
      { kind: 'progress', name: 'Postęp pracy', icon: 'chart-no-axes-combined' },
      { kind: 'upcoming', name: 'Najbliższe terminy', icon: 'calendar-days' },
      { kind: 'overdue', name: 'Zaległe zadania', icon: 'calendar-clock' },
      { kind: 'priorities', name: 'Priorytety zadań', icon: 'flag' },
    ],
    max_gadgets: 24,
    modal: null,
    ...values,
  };
}
function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  // Render the shared presentational shell so its real action slots remain testable.
  if (
    typeof element.type === 'function' &&
    ['PageHeader', 'PageHeaderBanner'].includes(element.type.name)
  )
    return [element, ...nodes(element.type(element.props))];
  return [element, ...nodes(element.props?.children)];
}
function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  if (typeof element !== 'object') return String(element);
  return text(element.props?.children);
}
function button(tree, label) {
  const match = nodes(tree).find((node) => node.type === 'button' && text(node) === label);
  assert.ok(match, `Missing button: ${label}`);
  return match;
}
function menuItems(tree, close = () => {}) {
  const actions = nodes(tree).find((node) => node.type?.name === 'DashboardActions');
  assert.ok(actions, 'Missing dashboard actions');
  return actions.type(actions.props).props.children(close);
}
const canvas = (tree) => nodes(tree).find((node) => node.props?.ariaLabel === 'Gadżety pulpitu');
const catalog = (tree) => nodes(tree).find((node) => typeof node.props?.add === 'function');

function harness(initialData = data()) {
  const slots = [],
    effects = [],
    requests = [],
    locations = [],
    guards = [],
    timers = [],
    confirms = [];
  let cursor = 0,
    queued = [],
    nextRequest,
    serial = 0;
  const actions = {
    modal: null,
    busy: false,
    error: '',
    close() {
      actions.modal = null;
    },
    open() {},
    act() {},
  };
  const document = {
    title: '',
    modalOpen: false,
    getElementById: () => null,
    querySelector() {
      return this.modalOpen ? {} : null;
    },
  };
  const navigator = { onLine: true };
  const react = {
    ...require('react'),
    useId: () => 'action-trigger',
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [
        slots[index],
        (value) => {
          slots[index] = typeof value === 'function' ? value(slots[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(callback, deps) {
      const index = cursor++;
      const previous = effects[index];
      if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i])))
        queued.push(() => {
          previous?.cleanup?.();
          effects[index] = { deps, cleanup: callback() };
        });
    },
  };
  const stubs = {
    'test:page': {
      setPageLocation: (url) => locations.push(url),
      pageRequest: (...args) => {
        requests.push(args);
        assert.ok(nextRequest, 'Unexpected request');
        return nextRequest(...args);
      },
    },
    'test:useDirtyGuard': { useDirtyGuard: (...args) => guards.push(args) },
    'test:usePageActions': { usePageActions: () => actions },
    'test:autoRefresh': {
      startAutoRefresh(interval, refresh) {
        const timer = { interval, refresh, disposed: false };
        timers.push(timer);
        return () => {
          timer.disposed = true;
        };
      },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : stubs[name] || require(name)),
    AbortController,
    Error,
    TypeError,
    document,
    navigator,
    crypto: { randomUUID: () => `uuid-${++serial}` },
    requestAnimationFrame: (callback) => callback(),
    window: { showConfirmModal: (options) => confirms.push(options) },
  });
  return {
    requests,
    locations,
    guards,
    timers,
    actions,
    document,
    navigator,
    confirms,
    respond(callback) {
      nextRequest = callback;
    },
    render() {
      cursor = 0;
      const tree = module.exports.DashboardView({
        initial: { data: initialData, api_url: '/api/v1/page/' },
        csrfToken: 'test-csrf',
      });
      const pending = queued;
      queued = [];
      pending.forEach((callback) => callback());
      return tree;
    },
    dispose() {
      effects.forEach((effect) => effect.cleanup?.());
    },
  };
}

test('refresh restores the default dashboard banner and editing hides the artwork', async () => {
  const uploaded = {
    ...data().dashboard,
    banner_preset: 'custom',
    banner_url: '/banner/?v=2',
    banner_crop: { x: 5, y: 65, zoom: 1.7 },
  };
  const app = harness(data({ dashboard: uploaded }));
  const banner = (tree) => nodes(tree).find((node) => node.props?.className === 'app-page-banner');
  const view = app.render();
  assert.equal(banner(view).props.children.props.src, uploaded.banner_url);
  assert.equal(banner(view).props.children.props.style.objectPosition, '5% 65%');
  assert.equal(banner(view).props.children.props.style.transform, 'scale(1.7)');
  assert.equal(banner(view).props.children.props.style.transformOrigin, '5% 65%');
  assert.equal(banner(view).props['data-banner'], 'custom');

  const dashboard = {
    ...uploaded,
    banner_preset: '',
    banner_url: '/static/img/marathon/stacja.webp',
    banner_crop: { x: 50, y: 50, zoom: 1 },
  };
  app.respond(async () => ({ type: 'pulpit-detail', data: data({ dashboard }) }));
  button(menuItems(view), 'Odśwież').props.onClick();
  await flush();
  const refreshed = app.render();
  assert.equal(banner(refreshed).props.children.props.src, dashboard.banner_url);
  assert.equal(banner(refreshed).props['data-banner'], 'station');
  assert.deepEqual(
    { ...banner(refreshed).props.children.props.style },
    {
      objectPosition: '50% 50%',
      transform: 'scale(1)',
      transformOrigin: '50% 50%',
    },
  );
  button(menuItems(refreshed), 'Edytuj pulpit').props.onClick();
  assert.equal(banner(app.render()), undefined);
  app.dispose();
});

test('dashboard menu shows each permitted action once and separates deletion', () => {
  const dashboard = data().dashboard;
  const owner = harness(data({ dashboard: { ...dashboard, manageable: true, deletable: true } }));
  const observer = harness(data({ dashboard: { ...dashboard, editable: false } }));
  const items = (app) =>
    nodes(menuItems(app.render()))
      .filter((node) => ['button', 'a', 'hr'].includes(node.type))
      .map((node) => (node.type === 'hr' ? 'separator' : text(node)));
  assert.deepEqual(items(owner), [
    'Odśwież',
    'Edytuj pulpit',
    'Ustawienia',
    'separator',
    'Usuń pulpit',
  ]);
  assert.deepEqual(items(observer), ['Odśwież']);
});

test('adding, moving and removing gadgets changes only the draft until save', () => {
  const app = harness();
  const view = app.render();
  assert.equal(catalog(view), undefined);
  button(menuItems(view), 'Edytuj pulpit').props.onClick();
  let tree = app.render();
  catalog(tree).props.add('progress');
  catalog(app.render()).props.add('progress');
  tree = app.render();
  assert.equal(canvas(tree).props.widgets.length, 3);
  assert.equal(new Set(canvas(tree).props.widgets.map((item) => item.id)).size, 3);
  canvas(tree).props.onChange(
    canvas(tree).props.widgets.map((item) => ({ ...item, y: item.y + 2 })),
  );
  tree = app.render();
  const [saved, firstAdded, secondAdded] = canvas(tree).props.widgets;
  canvas(tree).props.onRemove(saved.id);
  canvas(app.render()).props.onRemove(firstAdded.id);
  tree = app.render();
  assert.deepEqual(plain(canvas(tree).props.widgets), [plain(secondAdded)]);
  assert.match(text(tree), /Usunięto gadżet: Postęp pracy/);
  assert.deepEqual(app.guards.at(-1), [true, false]);
  assert.equal(app.requests.length, 0);
  button(tree, 'Anuluj').props.onClick();
  tree = app.render();
  assert.deepEqual(plain(canvas(tree).props.widgets), savedWidgets);
  assert.equal(canvas(tree).props.editing, false);
  assert.equal(catalog(tree), undefined);
  assert.deepEqual(app.guards.at(-1), [false, false]);
  assert.equal(app.locations.at(-1), '/dashboards/pulpit/');
  assert.equal(app.requests.length, 0);
});

test('removing the last gadget saves an empty layout with the current revision', async () => {
  const app = harness(data({ editing: true }));
  canvas(app.render()).props.onRemove(savedWidgets[0].id);
  let tree = app.render();
  assert.equal(canvas(tree), undefined);
  assert.ok(catalog(tree), 'The editor still allows adding a gadget to the empty draft');
  assert.deepEqual(app.guards.at(-1), [true, false]);
  assert.equal(app.requests.length, 0);

  app.respond(async () => ({
    page: {
      type: 'pulpit-detail',
      data: data({ grid: { ...data().grid, revision: 5, widgets: [] }, columns: [] }),
    },
  }));
  button(tree, 'Zapisz układ').props.onClick();
  await flush();
  assert.equal(app.requests.length, 1);
  assert.deepEqual(plain(app.requests[0][4]), { revision: 4, widgets: [] });
  tree = app.render();
  assert.equal(canvas(tree), undefined);
  assert.equal(catalog(tree), undefined);
  assert.equal(app.locations.at(-1), '/dashboards/pulpit/');
});

test('save posts one revisioned draft including new gadget kinds and accepts server IDs', async () => {
  const app = harness(data({ editing: true }));
  const entries = data().gadget_catalog;
  for (const entry of entries) catalog(app.render()).props.add(entry.kind);
  let tree = app.render();
  const drafts = canvas(tree).props.widgets.slice(1);
  assert.deepEqual(
    Array.from(drafts, ({ id }) => canvas(tree).props.renderWidget(id).props.data.label),
    entries.map(({ name }) => name),
  );
  let resolve;
  app.respond(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const save = button(tree, 'Zapisz układ');
  save.props.onClick();
  save.props.onClick();
  assert.equal(app.requests.length, 1);
  const request = app.requests[0];
  assert.equal(request[0], '/api/v1/page/');
  assert.equal(request[1], '/dashboards/pulpit/grid/');
  assert.equal(request[2], 'test-csrf');
  assert.equal(request[4].revision, 4);
  assert.equal(request[4].widgets[0].kind, undefined);
  assert.deepEqual(
    Array.from(request[4].widgets.slice(1), ({ kind }) => kind),
    entries.map(({ kind }) => kind),
  );
  for (const widget of request[4].widgets.slice(1)) assert.match(widget.id, /^new-/);
  tree = app.render();
  assert.equal(button(tree, 'Anuluj').props.disabled, true);
  assert.equal(canvas(tree).props.busy, true);
  assert.deepEqual(app.guards.at(-1), [true, true]);
  const widgets = plain(request[4].widgets).map(({ kind, ...item }, index) => ({
    ...item,
    id: item.id.startsWith('new-') ? String(41 + index) : item.id,
  }));
  resolve({
    page: { type: 'pulpit-detail', data: data({ grid: { ...data().grid, revision: 5, widgets } }) },
  });
  await flush();
  tree = app.render();
  assert.equal(canvas(tree).props.editing, false);
  assert.equal(catalog(tree), undefined);
  assert.deepEqual(plain(canvas(tree).props.widgets), widgets);
  assert.match(text(tree), /Układ pulpitu zapisany/);
  assert.deepEqual(app.guards.at(-1), [false, false]);
});

test('failed save preserves staged layout and retry revision while reload requires a discard decision', async () => {
  const app = harness(data({ editing: true }));
  canvas(app.render()).props.onChange([{ ...savedWidgets[0], w: 12 }]);
  app.respond(async () => {
    throw new Error('Pulpit został zmieniony.');
  });
  button(app.render(), 'Zapisz układ').props.onClick();
  await flush();
  let tree = app.render();
  assert.equal(canvas(tree).props.editing, true);
  assert.equal(canvas(tree).props.widgets[0].w, 12);
  assert.match(text(tree), /Pulpit został zmieniony/);
  assert.equal(button(tree, 'Zapisz układ').props.disabled, false);
  button(tree, 'Wczytaj aktualny układ').props.onClick();
  assert.equal(app.confirms.length, 1);
  assert.equal(app.requests.length, 1);
  button(tree, 'Zapisz układ').props.onClick();
  await flush();
  assert.equal(app.requests[1][4].revision, 4);
  app.respond(async () => ({
    type: 'pulpit-detail',
    data: data({ grid: { ...data().grid, revision: 6 } }),
  }));
  app.confirms[0].onConfirm();
  await flush();
  tree = app.render();
  assert.deepEqual(plain(canvas(tree).props.widgets), savedWidgets);
  assert.equal(canvas(tree).props.editing, true);
  assert.deepEqual(app.guards.at(-1), [false, false]);
  assert.equal(
    nodes(tree).some((node) => node.props?.role === 'alert'),
    false,
  );
});

test('auto refresh pauses during editing, modal work and offline state and restarts after cancel', async () => {
  const app = harness();
  let tree = app.render();
  assert.equal(app.timers.length, 1);
  const first = app.timers[0];
  app.respond(async () => ({ type: 'pulpit-detail', data: data() }));
  app.document.modalOpen = true;
  await first.refresh();
  app.document.modalOpen = false;
  app.navigator.onLine = false;
  await first.refresh();
  app.navigator.onLine = true;
  app.actions.modal = {};
  app.render();
  await first.refresh();
  app.actions.modal = null;
  app.actions.busy = true;
  app.render();
  await first.refresh();
  assert.equal(app.requests.length, 0);
  app.actions.busy = false;
  tree = app.render();
  button(menuItems(tree), 'Edytuj pulpit').props.onClick();
  tree = app.render();
  assert.equal(first.disposed, true);
  await first.refresh();
  assert.equal(app.requests.length, 0);
  button(tree, 'Anuluj').props.onClick();
  app.render();
  assert.equal(app.timers.length, 2);
  await app.timers[1].refresh();
  assert.equal(app.requests.length, 1);
  app.dispose();
  assert.equal(app.timers[1].disposed, true);
});

test('a direct gadget configuration form retains refresh failures for retry', async () => {
  const app = harness();
  app.actions.modal = {};
  const tree = app.render();
  app.respond(async () => {
    throw new Error('Nie można odświeżyć konfiguracji.');
  });
  const form = nodes(tree).find((node) => typeof node.props?.onSaved === 'function');
  await assert.rejects(form.props.onSaved(), /Nie można odświeżyć konfiguracji/);
  assert.ok(app.actions.modal);
});
