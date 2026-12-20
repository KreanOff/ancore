import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

// Run SearchPage, SearchToolbar and the real FieldControl DOM adapter together.
const bundle = await build({
  stdin: {
    contents: `export { default as SearchPage } from './src/filters/SearchPage';
      export { SearchToolbar } from './src/filters/SearchToolbar';
      export { FieldControl } from './src/forms/FormDialog';`,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  plugins: [
    {
      name: 'filter-data-boundary',
      setup(builder) {
        builder.onResolve(
          { filter: /\/shared\/(usePaginatedPage|usePageActions|useDirectorySelection)$/ },
          (args) => {
            if (!args.importer.endsWith('/filters/SearchPage.tsx')) return;
            return { path: args.path, namespace: 'filter-data-boundary' };
          },
        );
        builder.onLoad({ filter: /.*/, namespace: 'filter-data-boundary' }, (args) => {
          const mocks = {
            usePaginatedPage: 'export const usePaginatedPage = () => globalThis.currentWindow;',
            usePageActions:
              'export const usePageActions = () => ({ busy: false, error: "", modal: null, open: globalThis.openDialog });',
            useDirectorySelection:
              'export const useDirectorySelection = () => ({ count: 0, selected: new Set(), toggle() {}, toggleAll() {} });',
          };
          return { contents: mocks[args.path.split('/').at(-1)] };
        });
      },
    },
  ],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const require = createRequire(import.meta.url);
function find(node, component, predicate = () => true) {
  if (Array.isArray(node))
    return node.map((child) => find(child, component, predicate)).find(Boolean);
  if (!node?.props) return undefined;
  if ((!component || node.type === component) && predicate(node)) return node;
  return find(node.props.children, component, predicate);
}
function renderToolbar(toolbar) {
  const form = toolbar.type.render
    ? toolbar.type.render(toolbar.props, toolbar.ref)
    : toolbar.type(toolbar.props);
  const [hiddenFields, slots] = form.props.children;
  return { ...form, props: { ...form.props, children: [hiddenFields, slots.type(slots.props)] } };
}
function harness() {
  let previous, cleanup;
  const root = {
    children: [],
    append(element) {
      this.children.push(element);
    },
    replaceChildren() {
      this.children = [];
    },
  };
  class Input {
    setAttribute(name, value) {
      this[name] = value;
    }
  }
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    require: (name) =>
      name === 'react'
        ? {
            ...require(name),
            useRef: (initial) => ({ current: initial === null ? root : initial }),
            useState: (initial) => [initial, () => {}],
            useLayoutEffect: (effect, dependencies) => {
              if (previous && dependencies.every((value, index) => value === previous[index]))
                return;
              cleanup?.();
              previous = dependencies;
              cleanup = effect();
            },
          }
        : require(name),
    URLSearchParams,
    clearTimeout,
    FormData: class {
      constructor(form) {
        return form.children.map((input) => [input.name, input.value]);
      }
    },
    HTMLInputElement: Input,
    HTMLSelectElement: class {},
    document: {
      createElement: (tag) => {
        assert.equal(tag, 'input');
        return new Input();
      },
    },
    window: {},
  };
  vm.runInNewContext(bundle.outputFiles[0].text, context);
  const { SearchPage, SearchToolbar, FieldControl } = module.exports;
  function searchPage(initial, data = initial.data, queryData) {
    context.currentWindow = { data, queryData, loading: false, error: '', changePage() {} };
    return SearchPage({ initial, csrfToken: 'token' });
  }
  return {
    root,
    context,
    searchPage,
    render(initial, next = initial.data, fieldName, queryData) {
      const toolbar = find(searchPage(initial, next, queryData), SearchToolbar);
      assert.ok(toolbar, 'the basic filter toolbar remains mounted');
      const tree = renderToolbar(SearchToolbar(toolbar.props));
      assert.equal(tree.ref.current, root, 'the toolbar forwards its native form ref');
      const field = find(
        tree,
        FieldControl,
        (node) => !fieldName || node.props.field.name === fieldName,
      );
      assert.ok(field);
      FieldControl(field.props);
      return { toolbar: toolbar.props.data, field: field.props.field, tree };
    },
  };
}
function page(value = 'zapisane') {
  return {
    type: 'filter-search',
    title: 'Wszystkie zadania',
    api_url: '/api/page/',
    url: '/filters/search/',
    data: {
      basic_available: true,
      items: [],
      can_save: false,
      saved_filter: null,
      search_url: '/filters/search/',
      result_status: '',
      result_status_choices: [['closed', 'Zamknięte']],
      form: {
        fields: [
          {
            name: 'text',
            id: 'filter-text',
            label: 'Tekst',
            type: 'text',
            value,
            errors: [],
            attrs: {},
          },
        ],
      },
      pagination: { page: 1, start: 1, end: 50, count: 105, next: '/filters/search/?page=2' },
    },
  };
}

test('a query outside the basic controls offers a result count and reset without a text editor', () => {
  const app = harness(),
    initial = page();
  Object.assign(initial.data, {
    basic_available: false,
    jql: 'priority = high OR category = closed',
    clear_url: '/filters/search/?jql=',
  });
  const screen = app.searchPage(initial);
  assert.equal(find(screen, 'textarea'), undefined);
  const toolbar = find(screen, undefined, (node) => node.props.data?.form === initial.data.form);
  const result = toolbar.type(toolbar.props);
  const count = find(renderToolbar(result), undefined, (node) => node.props.listType === 'Zadania');
  assert.equal(count.props.listCount, 105);
  assert.equal(count.type(count.props).props.role, 'status');
  const reset = find(result.props.actions, 'a');
  assert.equal(reset.props.href, initial.data.clear_url);
  assert.equal(find(result.props.actions, 'button'), undefined);
});

test('filter creation belongs to normal toolbar actions and cannot submit the search', () => {
  const app = harness(),
    initial = page();
  initial.data.can_save = true;
  const screen = app.searchPage(initial);
  const toolbar = find(screen, undefined, (node) => node.props.data?.form === initial.data.form);
  const result = renderToolbar(toolbar.type(toolbar.props));
  const normal = find(result, 'div', (node) => node.props['data-toolbar-normal-actions'] === '');
  const create = find(normal, 'button');
  assert.ok(create.props.children.includes('Utwórz filtr'));
  assert.equal(create.props.type, 'button');
  assert.equal(create.props['aria-haspopup'], 'dialog');
});

test('changing filter result pages preserves an unapplied input draft and field identity', () => {
  const app = harness(),
    initial = page();
  const first = app.render(initial);
  const input = app.root.children[0];
  input.value = 'niezastosowany szkic';
  const secondPage = {
    ...initial.data,
    form: structuredClone(initial.data.form),
    pagination: { page: 2, start: 51, end: 100, count: 105, next: '/filters/search/?page=3' },
  };
  const next = app.render(initial, secondPage);
  assert.equal(next.field, first.field);
  assert.equal(next.toolbar.pagination.end, 100, 'results and counts reflect the new page');
  assert.equal(app.root.children[0], input, 'the imperative field DOM was not replaced');
  assert.equal(input.value, 'niezastosowany szkic');
});

test('a new filter search installs its new criteria instead of retaining the previous draft', () => {
  const app = harness(),
    initial = page();
  app.render(initial);
  const input = app.root.children[0];
  input.value = 'stary szkic';
  const changed = page('nowe zastosowane kryteria');
  const result = app.render(changed);
  assert.equal(result.field, changed.data.form.fields[0]);
  assert.notEqual(app.root.children[0], input);
  assert.equal(app.root.children[0].value, 'nowe zastosowane kryteria');
});

test('a live filter response accepts the new criteria and preserves text typed while waiting', () => {
  const app = harness();
  const initial = page();
  Object.assign(initial.data.form.fields[0], { name: 'q', id: 'filter-q' });
  app.render(initial, initial.data, 'q');
  const input = app.root.children[0];
  input.value = 'szkic wpisany w trakcie odczytu';
  const next = structuredClone(initial.data);
  next.form.fields.push({
    name: 'status',
    id: 'filter-status',
    label: 'Status',
    type: 'select',
    value: ['open'],
    choices: [{ value: 'open', label: 'Otwarte' }],
  });
  const { toolbar, tree } = app.render(initial, next, 'q', next);
  assert.equal(app.root.children[0], input);
  assert.equal(input.value, 'szkic wpisany w trakcie odczytu');
  assert.equal(toolbar.form.fields.find((field) => field.name === 'status').value[0], 'open');
  assert.equal(
    find(tree, undefined, (node) => node.props.label === 'Filtrowanie zadań').props.activeCount,
    1,
  );
});

test('the q search field retains its draft and identity after changing pages, independently of panel filters', () => {
  const app = harness(),
    initial = page();
  const query = initial.data.form.fields[0];
  Object.assign(query, { name: 'q', id: 'filter-q', label: 'Szukaj zadań' });
  initial.data.form.fields.push({
    ...query,
    name: 'status',
    id: 'filter-status',
    label: 'Status',
    value: 'open',
  });
  const first = app.render(initial, initial.data, 'q');
  const input = app.root.children[0];
  input.value = 'niezastosowane wyszukiwanie';
  const secondPage = {
    ...initial.data,
    form: structuredClone(initial.data.form),
    pagination: { page: 2, start: 51, end: 100, count: 105, next: '/filters/search/?page=3' },
  };
  const next = app.render(initial, secondPage, 'q');
  const searchSlot = find(next.tree, 'div', (node) =>
    node.props.className?.includes('app-toolbar__search'),
  );
  assert.ok(searchSlot, 'q is outside the collapsed filter panel, in the search slot');
  assert.equal(
    find(searchSlot, undefined, (node) => node.props.field?.name === 'q')?.props.field,
    query,
  );
  assert.equal(find(searchSlot, 'label')?.props.htmlFor, query.id);
  assert.equal(input.name, 'q', 'the original form field name is retained');
  assert.equal(next.field, first.field);
  assert.equal(app.root.children[0], input);
  assert.equal(input.value, 'niezastosowane wyszukiwanie');
  const filterMenu = find(next.tree, undefined, (node) => node.props.label === 'Filtrowanie zadań');
  assert.equal(
    find(filterMenu.props.children, undefined, (node) => node.props.field?.name === 'q'),
    undefined,
    'q is not duplicated inside Filtruj',
  );
  assert.equal(filterMenu.props.activeCount, 1, 'the active panel filter count excludes q');
  const [count, controls] = next.tree.props.children[1].props.children;
  assert.equal(count.props.listType, 'Zadania');
  assert.equal(count.props.listCount, 105, 'the result count reflects all matching tasks');
  assert.equal(controls.props.className, 'tasks-filterbar-left app-toolbar__controls');
});

test('creating a filter before the search delay submits the current input and opens the returned draft', async () => {
  const app = harness();
  const initial = page('');
  initial.data.can_save = true;
  initial.data.save_as_url = '/stale/';
  Object.assign(initial.data.form.fields[0], { name: 'q', id: 'query' });
  const calls = [];
  app.context.openDialog = (...args) => calls.push(args);
  const { tree } = app.render(initial);
  const action = find(tree, 'button', (node) => node.props.children?.includes('Utwórz filtr'));
  assert.ok(action);
  app.context.currentWindow.changeQuery = async (target) => {
    calls.push(target);
    return { can_save: true, save_as_url: '/filters/create/?q=Korekta' };
  };
  app.root.children[0].value = 'Korekta';
  const trigger = {};
  action.props.onClick({ currentTarget: trigger });
  await new Promise(setImmediate);
  assert.equal(new URL(calls[0], 'https://test.invalid').searchParams.get('q'), 'Korekta');
  assert.deepEqual(calls[1], ['/filters/create/?q=Korekta', trigger]);
});
