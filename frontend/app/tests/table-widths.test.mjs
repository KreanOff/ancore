import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/shared/table.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'],
  write: false,
});
const require = createRequire(import.meta.url);
const description = { key: 'description', label: 'Opis', width: 320, grow: true };
const columns = [
  { key: 'select', label: 'Zaznaczenie', width: 40 },
  { key: 'name', label: 'Nazwa', width: 250 },
  description,
];

function table(storage = new Map()) {
  const module = { exports: {} };
  const react = {
    useRef: (current) => ({ current }),
    useState(initial) {
      let state = typeof initial === 'function' ? initial() : initial;
      return [state, (next) => (state = typeof next === 'function' ? next(state) : next)];
    },
  };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : require(name)),
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  const { useTableWidths, Resize } = module.exports;
  const { style, resize, widths } = useTableWidths(columns, 'categories');
  const width = widths.description ?? description.width;
  const handle = Resize({ column: description, resize, width });
  return { grid: style['--tasks-directory-grid'], resize, handle: handle.props };
}

test('resetting a saved width restores the flexible column and preserves older preferences', () => {
  const storage = new Map([
    [
      'categories:directoryColumnWidths:v4:select-menu-name-description',
      '{"name":280,"select":90}',
    ],
  ]);
  const initial = table(storage);
  assert.equal(initial.grid, 'var(--data-table-control-width) 280px minmax(320px, 1fr)');
  initial.resize('description', 420);
  const reopened = table(storage);
  assert.equal(reopened.grid, 'var(--data-table-control-width) 280px 420px');
  reopened.resize('description');
  assert.equal(table(storage).grid, initial.grid);
});

test('arrow keys resize from the stretched cell width and double-click restores automatic sizing', () => {
  for (const [key, width] of [
    ['ArrowLeft', 1510],
    ['ArrowRight', 1530],
  ]) {
    const storage = new Map();
    const initial = table(storage);
    initial.handle.onKeyDown({
      key,
      currentTarget: { parentElement: { offsetWidth: 1520 } },
      preventDefault() {},
    });
    const resized = table(storage);
    assert.equal(resized.grid, `var(--data-table-control-width) 250px ${width}px`);
    resized.handle.onDoubleClick({ shiftKey: false });
    assert.equal(table(storage).grid, initial.grid);
  }
});

test('Home resets just the focused column and exposes the reset shortcuts', () => {
  const storage = new Map();
  const { resize, handle } = table(storage);
  resize('name', 325);
  resize('description', 480);
  assert.match(handle.title, /Shift \+ dwuklik/);
  assert.equal(handle['aria-description'], handle.title);
  assert.match(handle['aria-keyshortcuts'], /Home Shift\+Home/);
  let prevented = false;
  handle.onKeyDown({ key: 'Home', preventDefault: () => (prevented = true) });
  assert.ok(prevented);
  assert.equal(table(storage).grid, 'var(--data-table-control-width) 325px minmax(320px, 1fr)');
});

for (const shortcut of ['Shift+Home', 'Shift+double-click']) {
  test(`${shortcut} resets the whole table without re-importing legacy widths`, () => {
    const other = 'other:directoryColumnWidths:v4:select-name-description';
    const storage = new Map([
      [
        'categories:directoryColumnWidths:v4:select-menu-name-description',
        '{"name":325,"description":480}',
      ],
      [other, '{"name":100}'],
    ]);
    const { grid, handle } = table(storage);
    assert.equal(grid, 'var(--data-table-control-width) 325px 480px');
    if (shortcut === 'Shift+Home') {
      handle.onKeyDown({ key: 'Home', shiftKey: true, preventDefault() {} });
    } else {
      handle.onDoubleClick({ shiftKey: true });
    }
    assert.equal(table(storage).grid, table().grid);
    assert.equal(storage.get(other), '{"name":100}');
  });
}
