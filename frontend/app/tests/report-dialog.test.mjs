import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const bundle = await build({
  entryPoints: [new URL('../src/spaces/ReportDialog.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', '../shared/page', '../forms/FormDialog'],
  write: false,
});
const catalog = {
  create_url: '/space/abc/reports/create/',
  period_choices: [
    ['day', 'Dzień'],
    ['3d', '3 dni'],
    ['week', 'Tydzień'],
    ['month', 'Miesiąc'],
    ['quarter', 'Kwartał'],
  ],
  metric_choices: [
    { group: 'Postęp', value: 'total', label: 'Wszystkie' },
    { group: 'Postęp', value: 'open', label: 'Otwarte' },
  ],
  statistic_choices: [
    { value: 'priority', label: 'Priorytet', options: [{ value: 'high', label: 'Wysoki' }] },
    { value: 'status', label: 'Status', options: [{ value: 'done', label: 'Gotowe' }] },
  ],
};

function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props.children)];
}

function dialog(report = null) {
  const slots = [],
    calls = [],
    confirmations = [],
    saved = [];
  let cursor = 0;
  const hooks = {
    ...require('react'),
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [
        slots[index],
        (value) => {
          slots[index] = typeof value === 'function' ? value(slots[index]) : value;
        },
      ];
    },
    useRef: (current) => (slots[cursor++] ||= { current }),
    useEffect() {},
    useId: () => 'report',
    useMemo: (compute) => compute(),
  };
  const page = {
    pageRequest: (api, url, token, signal, body) =>
      new Promise((resolve, reject) => calls.push({ api, url, token, body, resolve, reject })),
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    AbortController,
    Error,
    window: {
      showConfirmModal: (options) => {
        confirmations.push(options);
      },
    },
    requestAnimationFrame() {},
    FormData: class extends FormData {
      constructor({ name, metrics }) {
        super();
        this.set('name', name);
        for (const metric of metrics) this.append('metrics', metric);
      }
    },
    require: (name) => {
      if (name === 'react') return hooks;
      if (name === '../shared/page') return page;
      if (name === '../forms/FormDialog') return {};
      return require(name);
    },
  });
  function render() {
    cursor = 0;
    return module.exports.default({
      catalog,
      report,
      api: '/api/v1/page/',
      csrfToken: 'token',
      onSaved: () => saved.push(true),
    });
  }
  const find = (key, value) => nodes(render()).find((node) => node.props[key] === value)?.props;
  return {
    calls,
    confirmations,
    saved,
    render,
    find,
    add: () =>
      nodes(render())
        .find((node) => node.props.className === 'task-filter-rules__footer')
        .props.children[0].props.onClick(),
    submit: (name, metrics = []) =>
      nodes(render())
        .find((node) => node.type === 'form')
        .props.onSubmit({
          preventDefault() {},
          currentTarget: { name, metrics },
        }),
  };
}

test('create accepts a named statistic alone and clears the old value after a field change', async () => {
  const app = dialog();
  await app.submit('   ');
  assert.equal(app.find('name', 'name')['aria-invalid'], true);
  await app.submit('Realizacja');
  assert.equal(app.find('name', 'metrics')['aria-invalid'], true);
  app.add();
  app.find('aria-label', 'Nazwa statystyki').onChange({ target: { value: '  Gotowe  ' } });
  app.find('label', 'Pole zadania').onChange('priority');
  app.find('label', 'Wartość pola').onChange('high');
  app.find('label', 'Pole zadania').onChange('status');
  assert.equal(app.find('label', 'Wartość pola').value, '');
  await app.submit('Realizacja');
  assert.equal(app.find('label', 'Wartość pola').invalid, true);
  assert.equal(app.calls.length, 0);
  app.find('label', 'Wartość pola').onChange('done');
  const saving = app.submit(' Realizacja ');
  await app.submit('Realizacja');
  assert.equal(app.calls.length, 1);
  assert.equal(app.render().props.pending, true);
  const [call] = app.calls;
  assert.equal(call.url, catalog.create_url);
  assert.equal(call.body.get('name'), 'Realizacja');
  assert.equal(call.body.get('collection_period'), 'day');
  assert.equal(call.body.get('retention_count'), '0');
  assert.deepEqual(JSON.parse(call.body.get('statistics')), [
    { label: 'Gotowe', field: 'status', value: 'done' },
  ]);
  call.resolve({ saved: true, id: 8 });
  await saving;
  assert.deepEqual(app.saved, [true]);
});

test('collection period comes from the catalog and custom retention is a whole number from 1 to 1000', async () => {
  const app = dialog();
  const period = app.find('label', 'Okres raportu');
  assert.equal(period.options, catalog.period_choices);
  period.onChange('3d');
  assert.equal(app.render().props.dirty, true);
  assert.match(app.find('id', period.describedBy).children.join(''), /od dnia zapisu/);
  const retention = app.find('label', 'Zachowaj');
  assert.deepEqual(
    Array.from(retention.options, ([value]) => value),
    ['0', '5', '10', '20', '50', '100', 'custom'],
  );
  retention.onChange('custom');
  assert.match(app.find('id', retention.describedBy).children, /trwale usunięte/);
  for (const value of ['', '0', '-1', '1.5', '1001']) {
    app.find('type', 'number').onChange({ target: { value } });
    await app.submit('Raport', ['open']);
    assert.equal(app.find('type', 'number')['aria-invalid'], true);
    assert.equal(app.find('type', 'number')['aria-describedby'], app.find('role', 'alert').id);
  }
  assert.equal(app.calls.length, 0);
  app.find('type', 'number').onChange({ target: { value: '1000' } });
  const saving = app.submit('Raport', ['open']);
  assert.equal(app.calls[0].body.get('collection_period'), '3d');
  assert.deepEqual(app.calls[0].body.getAll('retention_count'), ['1000']);
  app.calls[0].resolve({ saved: true });
  await saving;
});

const existing = {
  name: 'Pilne',
  edit_url: '/space/abc/reports/1/edit/',
  metrics: ['open'],
  statistics: [],
  collection_period: 'week',
  retention_count: 12,
  snapshot_count: 9,
};

test('shortening existing history waits for confirmation and sends the selected limit once', async () => {
  const app = dialog(existing);
  assert.equal(app.find('name', 'collection_period').value, 'week');
  assert.equal(app.find('name', 'retention_count').value, 'custom');
  assert.equal(app.find('type', 'number').value, '12');
  app.find('label', 'Zachowaj').onChange('5');
  assert.equal(app.find('type', 'number'), undefined);
  await app.submit(existing.name, existing.metrics);
  assert.equal(app.calls.length, 0);
  assert.equal(app.render().props.pending, false);
  assert.match(app.confirmations[0].messageText, /5 z 9/);
  app.confirmations[0].onConfirm();
  app.confirmations[0].onConfirm();
  assert.equal(app.calls.length, 1);
  assert.equal(app.calls[0].body.get('retention_count'), '5');
  assert.equal(app.calls[0].body.get('collection_period'), 'week');
  app.calls[0].resolve({ saved: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(app.saved, [true]);
});

test('cancel leaves the draft editable and setting a limit large enough for all existing reports saves directly', async () => {
  const app = dialog({ ...existing, retention_count: 0 });
  app.find('label', 'Zachowaj').onChange('custom');
  app.find('type', 'number').onChange({ target: { value: '1' } });
  await app.submit(existing.name, existing.metrics);
  assert.equal(app.confirmations.length, 1);
  assert.equal(app.calls.length, 0);
  app.find('type', 'number').onChange({ target: { value: '9' } });
  const saving = app.submit(existing.name, existing.metrics);
  assert.equal(app.confirmations.length, 1);
  assert.equal(app.calls[0].body.get('retention_count'), '9');
  app.calls[0].resolve({ saved: true });
  await saving;
});

test('a response without a save confirmation keeps the report open', async () => {
  const app = dialog();
  const saving = app.submit('Postęp', ['open']);
  app.calls[0].resolve({ saved: false });
  await saving;
  assert.equal(app.find('role', 'alert').children, 'Nie udało się potwierdzić zapisu raportu.');
  assert.equal(app.render().props.pending, false);
  assert.deepEqual(app.saved, []);
});

test('edit rejects duplicate labels, supports removal and preserves choices on a failed save', async () => {
  const report = {
    name: 'Postęp',
    edit_url: '/space/abc/reports/8/edit/',
    metrics: ['open'],
    statistics: [{ label: 'Pilne', field: 'priority', value: 'high' }],
  };
  const app = dialog(report);
  assert.equal(app.find('value', 'open').defaultChecked, true);
  assert.equal(app.find('label', 'Wartość pola').value, 'high');
  app.find('aria-label', 'Nazwa statystyki').onChange({ target: { value: ' otwarte ' } });
  await app.submit(report.name, ['open']);
  assert.equal(app.find('aria-label', 'Nazwa statystyki')['aria-invalid'], true);
  app.find('aria-label', 'Usuń statystykę 1').onClick();
  assert.equal(app.find('aria-label', 'Nazwa statystyki'), undefined);
  const saving = app.submit(report.name, ['total', 'open']);
  const [call] = app.calls;
  assert.equal(call.url, report.edit_url);
  assert.deepEqual(call.body.getAll('metrics'), ['total', 'open']);
  assert.equal(call.body.get('statistics'), '[]');
  call.reject(new Error('Brak połączenia.'));
  await saving;
  assert.equal(app.find('role', 'alert').children, 'Brak połączenia.');
  assert.equal(app.render().props.dirty, true);
  assert.equal(app.render().props.pending, false);
  assert.deepEqual(app.saved, []);
});
