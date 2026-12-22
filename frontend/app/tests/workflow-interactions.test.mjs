import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const bundle = await build({
  entryPoints: [new URL('../src/spaces/WorkflowBoard.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react-dom'],
  write: false,
});

function stage(key, flow, transitions) {
  const values = { key, flow_stage: flow, transitions, position_x: '-80', position_y: '20' };
  return { fields: Object.entries(values).map(([field_name, value]) => ({ field_name, value })) };
}

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node?.props) return [];
  if (typeof node.type === 'function') return elements(node.type(node.props));
  if (node.props.className === 'work-flow-viewport') {
    node.ref.current = {
      clientWidth: 800,
      clientHeight: 600,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      contains: () => true,
      focus() {},
    };
  }
  return [node.props, ...elements(node.props.children)];
}

// Keep the board's hooks between interactions. Its parent owns draft history as in ConfigurationForm.
function board() {
  const forms = [
    stage('A', 'queue', ['B', 'C']),
    stage('B', 'active', ['A', 'C']),
    stage('C', 'done', ['B']),
  ];
  let data = { sets: [{ key: 'statuses', forms }] };
  const past = [];
  const hooks = [];
  let cursor = 0;
  function useState(initial) {
    const index = cursor++;
    if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
    return [
      hooks[index],
      (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next;
      },
    ];
  }
  const react = {
    ...require('react'),
    useState,
    useRef: (value) => useState({ current: value })[0],
    useMemo: (create) => create(),
    useId: () => 'workflow',
    useLayoutEffect() {},
    useEffect() {},
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : require(name)),
    document: {
      elementFromPoint: (x) =>
        x === 120 ? { closest: () => ({ dataset: { stage: 'A' } }) } : null,
    },
    requestAnimationFrame: (callback) => callback(),
  });
  const app = {
    pending: false,
    past,
    values: (name) =>
      Array.from(data.sets[0].forms, ({ fields }) =>
        structuredClone(fields.find((field) => field.field_name === name).value),
      ),
    find(name) {
      cursor = 0;
      const tree = module.exports.default({
        data,
        group: data.sets[0],
        pending: app.pending,
        actions: { dirty: !!past.length },
        onChange(next) {
          past.push(data);
          data = next;
        },
        history: {
          canUndo: !!past.length,
          onUndo() {
            data = past.pop();
          },
        },
      });
      hooks.length = cursor;
      return elements(tree).find(
        (props) => props['aria-label'] === name || props.className === name,
      );
    },
    click(name) {
      const control = app.find(name);
      assert.ok(control && !control.disabled, `Missing or disabled: ${name}`);
      control.onClick({ detail: 1 });
    },
    key(key, name) {
      const shell = app.find('work-flow-shell');
      const control = name ? app.find(name) : shell;
      const event = {
        key,
        preventDefault() {
          this.defaultPrevented = true;
        },
        target: {
          closest(selector) {
            if (
              !selector.includes('.work-flow-edge-hit') ||
              control.className !== 'work-flow-edge-hit'
            )
              return null;
            return selector.includes('aria-pressed') && !control['aria-pressed'] ? null : control;
          },
        },
      };
      if (name) control.onKeyDown?.(event);
      shell.onKeyDown(event);
    },
  };
  return app;
}

test('removing a selected arrow preserves its reverse and siblings and is undoable', () => {
  const app = board();
  const original = app.values('transitions');
  app.click('A → B');
  assert.equal(app.past.length, 0);
  app.click('Usuń przejście');
  assert.deepEqual(app.values('transitions'), [['C'], ['A', 'C'], ['B']]);
  assert.equal(app.find('Usuń przejście'), undefined);
  app.click('Cofnij zmianę');
  assert.deepEqual(app.values('transitions'), original);
});

test('Delete requires a selected and focused arrow, and Escape clears selection', () => {
  const app = board();
  app.key('Enter', 'A → B');
  assert.equal(app.find('A → B')['aria-pressed'], true);
  app.key('Delete', 'B → C');
  assert.equal(app.past.length, 0);
  app.key('Delete', 'Ułóż etapy');
  assert.equal(app.past.length, 0);
  app.key('Escape', 'A → B');
  app.key('Delete', 'A → B');
  assert.equal(app.past.length, 0);
  app.key('Enter', 'A → B');
  app.key('Delete', 'A → B');
  assert.deepEqual(app.values('transitions'), [['C'], ['A', 'C'], ['B']]);
});

test('connecting from a port adds only a new destination and Escape cancels the gesture', () => {
  const app = board();
  app.click('Dodaj przejście z: C');
  app.key('Escape');
  app.click('Etap: A');
  assert.equal(app.past.length, 0);
  app.click('Dodaj przejście z: C');
  app.click('Etap: B');
  assert.equal(app.past.length, 0);
  app.click('Etap: A');
  assert.deepEqual(app.values('transitions'), [
    ['B', 'C'],
    ['A', 'C'],
    ['B', 'A'],
  ]);
  assert.equal(app.past.length, 1);
});

test('automatic layout separates overlapping stages as one edit without changing transitions', () => {
  const app = board();
  const original = app.values('transitions');
  app.click('Ułóż etapy');
  app.click('Ułóż etapy');
  assert.equal(app.past.length, 1);
  assert.deepEqual(app.values('transitions'), original);
  const y = app.values('position_y');
  assert.equal(new Set(app.values('position_x').map((x, i) => [x, y[i]].join(','))).size, 3);
  app.click('Cofnij zmianę');
  assert.deepEqual(app.values('position_x'), ['-80', '-80', '-80']);
  assert.deepEqual(app.values('position_y'), ['20', '20', '20']);
});

test('dragging a port previews a transition and only commits on a valid drop', () => {
  const app = board();
  const original = app.values('position_x');
  for (const [clientX, cancel] of [
    [120, true],
    [80, false],
    [120, false],
  ]) {
    const port = app.find('Dodaj przejście z: C');
    port.onPointerDown({
      button: 0,
      clientX: 50,
      clientY: 40,
      pointerId: 1,
      currentTarget: { setPointerCapture() {} },
    });
    port.onPointerMove({ clientX, clientY: 40 });
    assert.ok(app.find('work-flow-edge is-selected work-flow-link'));
    assert.equal(app.past.length, 0);
    if (cancel) app.key('Escape');
    port.onPointerUp({ clientX, clientY: 40 });
    port.onClick({ detail: 1 });
    assert.equal(app.find('Przejście między etapami'), undefined);
    assert.equal(app.find('work-flow-edge is-selected work-flow-link'), undefined);
  }
  assert.equal(app.past.length, 1);
  assert.deepEqual(app.values('transitions')[2], ['B', 'A']);
  assert.deepEqual(app.values('position_x'), original);
});

test('saving locks layout, ports and deleting the selected transition', () => {
  const app = board();
  app.click('A → B');
  app.pending = true;
  for (const name of ['Ułóż etapy', 'Dodaj przejście z: C', 'Usuń przejście']) {
    assert.ok(app.find(name).disabled, name);
  }
  app.key('Delete', 'A → B');
  assert.equal(app.past.length, 0);
});
