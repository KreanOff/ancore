import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/shared/LocalDirectoryTable.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', './DirectoryToolbar', './ToolbarQueryPanel', './table'],
  write: false,
});
const require = createRequire(import.meta.url);
const columns = [
  { key: 'name', label: 'Nazwa', icon: 'users', width: 140 },
  { key: 'role', label: 'Rola', icon: 'user-round', width: 120, filterable: true },
  { key: 'stage', label: 'Etap', icon: 'circle-dot', width: 120, filterable: true },
];
const rows = [
  { id: 1, label: 'Alicja', values: { name: 'Alicja', role: 'Członek', stage: 'Aktywny' } },
  { id: 2, label: 'Bartek', values: { name: 'Bartek', role: 'Obserwator', stage: 'Aktywny' } },
  { id: 3, label: 'Celina', values: { name: 'Celina', role: 'Członek', stage: 'Oczekujący' } },
  { id: 4, label: 'Daniel', values: { name: 'Daniel', role: 'Administrator', stage: 'Aktywny' } },
];

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  return [element, ...nodes(element.props?.children)];
}

function table(items = rows) {
  const module = { exports: {} };
  const state = [];
  let cursor = 0;
  let selected = new Set([1, 2]);
  const boundaries = {
    react: {
      ...require('react'),
      useState(value) {
        const index = cursor++;
        if (!(index in state)) state[index] = value;
        return [
          state[index],
          (next) => {
            state[index] = typeof next === 'function' ? next(state[index]) : next;
          },
        ];
      },
      useRef(value) {
        return { current: value };
      },
      useLayoutEffect() {},
    },
    './DirectoryToolbar': { Toolbar: 'Toolbar' },
    './ToolbarQueryPanel': {
      ToolbarFieldSort: 'ToolbarFieldSort',
      ToolbarFilterPanel: 'ToolbarFilterPanel',
      ToolbarQueryClear: 'ToolbarQueryClear',
      ToolbarQueryValues: 'ToolbarQueryValues',
    },
    './table': { Resize: 'Resize', useTableWidths: () => ({ widths: {} }) },
  };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => boundaries[name] ?? require(name),
  });
  return {
    get selected() {
      return [...selected];
    },
    render() {
      cursor = 0;
      const tree = nodes(
        module.exports.LocalDirectoryTable({
          columns,
          rows: items,
          label: 'Członkowie',
          segment: 'members-test',
          searchLabel: 'Szukaj osób',
          emptyLabel: 'Brak osób.',
          emptyDescription: '',
          selected,
          onSelect: (ids) => {
            selected = ids;
          },
          busy: false,
        }),
      );
      const toolbar = tree.find((node) => node.type === 'Toolbar');
      const controls = nodes(toolbar.props.filters);
      const panel = controls.find((node) => node.type === 'ToolbarFilterPanel');
      return {
        pagination: tree.find((node) => node.type?.name === 'Pagination').props,
        filter: panel.props,
        values: controls.find((node) => node.type === 'ToolbarQueryValues').props,
        clear: panel.props.footer.props,
        sort: controls.find((node) => node.type === 'ToolbarFieldSort').props,
        names: Array.from(
          tree.filter(
            (node) => node.type === 'input' && node.props['aria-label'].startsWith('Zaznacz: '),
          ),
          (node) => node.props['aria-label'].slice('Zaznacz: '.length),
        ),
      };
    },
  };
}

test('local filters join options within one field and intersect fields while resetting selection', () => {
  const app = table();
  let view = app.render();
  assert.equal(view.values.multiple, true);
  assert.equal(view.filter.field, 'role');
  view.values.onSelect('Członek');
  view = app.render();
  assert.deepEqual(view.names, ['Alicja', 'Celina']);
  assert.deepEqual(app.selected, []);
  view.values.onSelect('Obserwator');
  view = app.render();
  assert.deepEqual(view.names, ['Alicja', 'Bartek', 'Celina']);
  assert.equal(view.filter.activeCount, 1);
  view.filter.onField('stage');
  app.render().values.onSelect('Aktywny');
  view = app.render();
  assert.deepEqual(view.names, ['Alicja', 'Bartek']);
  assert.equal(view.filter.activeCount, 2);
  view.filter.onField('role');
  app.render().values.onSelect('');
  assert.deepEqual(app.render().names, ['Alicja', 'Bartek', 'Daniel']);
  app.render().clear.onClick();
  view = app.render();
  assert.deepEqual(view.names, ['Alicja', 'Bartek', 'Celina', 'Daniel']);
  assert.equal(view.clear.disabled, true);
});

test('sorting remains local and keeps selected rows through sort and reset', () => {
  const app = table();
  app.render().sort.onChange('', 'desc');
  assert.equal(app.render().sort.active, false);
  app.render().sort.onChange('name', 'desc');
  let view = app.render();
  assert.deepEqual(view.names, ['Daniel', 'Celina', 'Bartek', 'Alicja']);
  assert.deepEqual(app.selected, [1, 2]);
  assert.equal(view.sort.active, true);
  view.sort.onReset();
  view = app.render();
  assert.deepEqual(view.names, ['Alicja', 'Bartek', 'Celina', 'Daniel']);
  assert.equal(view.sort.active, false);
});

test('local edits keep the complete draft but show and select only the current page', () => {
  const app = table(
    Array.from({ length: 55 }, (_, index) => ({
      ...rows[0],
      id: index,
      label: 'Osoba ' + index,
      values: { ...rows[0].values, name: String(index) },
    })),
  );
  const first = app.render();
  assert.equal(first.names.length, 50);
  first.pagination.onChange(first.pagination.data.next);
  const second = app.render();
  assert.equal(second.names.length, 5);
  assert.equal(second.names[0], 'Osoba 50');
  assert.deepEqual(app.selected, []);
  second.sort.onChange('name', 'desc');
  assert.equal(app.render().pagination.data.page, 1);
  assert.equal(app.render().names[0], 'Osoba 54');
});

test('long local directories expose the first, adjacent and final pages with accurate ranges', () => {
  const app = table(
    Array.from({ length: 453 }, (_, id) => ({ ...rows[0], id, label: String(id) })),
  );
  app.render().pagination.onChange('5');
  const middle = app.render().pagination.data;
  assert.deepEqual(
    Array.from(middle.pages, ({ label }) => label),
    ['1', '…', '4', '5', '6', '…', '10'],
  );
  assert.equal(middle.pages.find((entry) => entry.current).label, '5');
  assert.deepEqual([middle.start, middle.end, middle.count], [201, 250, 453]);
  app.render().pagination.onChange(middle.pages.at(-1).url);
  const last = app.render();
  assert.deepEqual(last.names, ['450', '451', '452']);
  assert.equal(last.pagination.data.next, '');
  assert.equal(last.pagination.data.previous, '9');
});
