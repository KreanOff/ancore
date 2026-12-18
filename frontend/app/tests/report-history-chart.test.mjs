import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const bundle = await build({
  entryPoints: [new URL('../src/spaces/ReportHistoryChart.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'],
  write: false,
});

function elements(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(elements);
  return [tree, ...elements(tree.props.children)];
}

function chart(values, width = 640) {
  const points = values.map((value, index) => {
    const date = new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10);
    return { date, value, captured_at: value === null ? null : date + 'T09:00:00Z' };
  });
  const state = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state)) state[slot] = initial;
      return [
        state[slot],
        (value) => {
          state[slot] = value;
        },
      ];
    },
    useMemo: (compute) => compute(),
    useRef: () => ({ current: { clientWidth: width } }),
    useLayoutEffect: (effect) => effect()(),
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : require(name)),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  const render = () => {
    cursor = 0;
    return module.exports.default({ points, label: 'Pilne' });
  };
  render();
  return {
    render,
    nodes: (type) =>
      elements(render())
        .filter((node) => node.type === type)
        .map((node) => node.props),
    key(key) {
      let handled = false;
      render().props.onKeyDown({
        key,
        preventDefault: () => {
          handled = true;
        },
      });
      return handled;
    },
  };
}

test('gaps break the line, isolated samples remain visible and zero stays on the baseline', () => {
  const app = chart([0, 1, null, 2, null, 4, 0, null]);
  assert.equal(app.nodes('path')[0].d.replace(/[^ML]/g, ''), 'MLML');
  const dots = app.nodes('circle');
  assert.equal(dots.length, 5);
  assert.equal(dots[0].cy, dots[4].cy);
  assert.ok(dots[0].cy > dots[2].cy);
  assert.equal(app.render().props['aria-valuenow'], 7);
  assert.match(app.render().props['aria-valuetext'], /07\.01\.2026 · 0/);
});

test('a single day is legible, with empty periods distinct from a measured zero', () => {
  const app = chart([0]);
  assert.equal(app.nodes('circle').length, 1);
  assert.ok(Number.isFinite(app.nodes('circle')[0].cx));
  assert.equal(app.nodes('path').length, 0);
  for (const values of [[], [null, null]]) {
    assert.match(chart(values).render().props.children, /Brak pomiarów/);
  }
});

test('one slider exposes dates, missing values and decimal readings by keyboard and pointer', () => {
  const app = chart([null, 1.5, 2, null]);
  assert.equal(app.render().props.role, 'slider');
  assert.equal(elements(app.render()).filter((node) => node.props.tabIndex === 0).length, 1);
  assert.ok(app.key('ArrowLeft'));
  assert.match(app.render().props['aria-valuetext'], /02\.01\.2026 · 1,5/);
  assert.ok(app.key('End'));
  assert.match(app.render().props['aria-valuetext'], /04\.01\.2026 · Brak pomiaru/);
  assert.equal(app.key('Tab'), false);
  const svg = { dataset: {}, getBoundingClientRect: () => ({ left: 100, width: 320 }) };
  app.nodes('svg')[0].onPointerDown({ target: svg, currentTarget: svg, clientX: 100 });
  assert.equal(app.render().props['aria-valuenow'], 1);
  app.nodes('svg')[0].onPointerMove({ target: svg, currentTarget: svg, clientX: 320 });
  assert.equal(app.render().props['aria-valuenow'], 3);
});

test('the mobile axis thins date labels and retains isolated days in a sparse yearly series', () => {
  const values = Array(366).fill(null);
  values[42] = 100000;
  values[290] = 0;
  const narrow = chart(values, 280);
  const wide = chart(values, 820);
  const dates = (app) =>
    app.nodes('text').filter(({ children }) => /^\d{2}\.\d{2}\.\d{4}$/.test(children));
  assert.ok(dates(narrow).length < dates(wide).length);
  assert.equal(dates(narrow)[0].children, '01.01.2026');
  assert.equal(dates(narrow).at(-1).children, '01.01.2027');
  assert.equal(narrow.nodes('circle').length, 2);
  assert.equal(narrow.nodes('path').length, 0);
  const date = narrow.nodes('circle')[0]['data-date'];
  narrow.nodes('svg')[0].onPointerMove({ target: { dataset: { date } } });
  assert.equal(narrow.render().props['aria-valuenow'], 43);
});
