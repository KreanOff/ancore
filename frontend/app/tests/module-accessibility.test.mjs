import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `export { default as CalendarPage } from './src/calendar/CalendarPage';
      export { EventEditor } from './src/calendar/EventEditor';
      export { default as DocumentDialog } from './src/documents/DocumentDialog';
      export { AttachmentPreview } from './src/tasks/AttachmentPreview';
      export { SettingsFields } from './src/workspaces/WorkspaceForm';`,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const require = createRequire(import.meta.url);

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  if (!element.props) return [];
  const children = Object.values(element.props).flatMap(nodes);
  if (
    ['FieldErrors', 'ModuleFields', 'ColorControl', 'IconColorField'].includes(element.type?.name)
  )
    children.push(...nodes(element.type(element.props)));
  return [element, ...children];
}
function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  return typeof element === 'object' ? text(element.props?.children) : String(element);
}
function harness() {
  const slots = [];
  const document = { activeElement: null };
  let cursor = 0;
  let effects = [];
  const slot = (initialize) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initialize();
    return slots[index];
  };
  const react = {
    ...require('react'),
    useState(initial) {
      const state = slot(() => ({ value: typeof initial === 'function' ? initial() : initial }));
      return [
        state.value,
        (next) => (state.value = typeof next === 'function' ? next(state.value) : next),
      ];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo: (calculate) => calculate(),
    useEffect: (effect) => effects.push(effect),
  };
  class TestFormData extends FormData {
    constructor(form) {
      super();
      for (const [name, value] of Object.entries(form?.values || {})) this.set(name, value);
    }
  }
  const module = { exports: {} };
  let response = { error: 'Sprawdź formularz.', errors: {} };
  let ok = false;
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : require(name)),
    Date,
    Error,
    TypeError,
    URL,
    URLSearchParams,
    AbortController,
    AbortSignal,
    document,
    FormData: TestFormData,
    DataTransfer: class {
      files = [];
      items = { add: (file) => this.files.push(file) };
    },
    location: { origin: 'https://ancore.test' },
    window: {},
    fetch: async () => ({
      ok,
      status: ok ? 200 : 400,
      headers: { get: () => 'application/json' },
      json: async () => response,
    }),
  });
  return {
    document,
    render(component, props) {
      cursor = 0;
      effects = [];
      return module.exports[component](props);
    },
    effects: () => effects.forEach((effect) => effect()),
    failWith: (next) => (response = next),
    succeedWith(next) {
      ok = true;
      response = next;
    },
  };
}

test('attachment preview keeps focus target and download through a failed read and retry', async () => {
  const app = harness();
  const url = '/workplaces/demo/space/product/tasks/P-1/files/5/';
  const trigger = {};
  const render = () => {
    const viewer = app.render('AttachmentPreview', {
      api: '/workplaces/demo/api/v1/page/',
      csrfToken: 'token',
      file: { name: 'Plan.pdf', url, preview_url: url + 'preview/' },
      trigger,
    });
    const dialog = viewer.type(viewer.props);
    assert.equal(dialog.props.returnFocus, trigger);
    assert.equal(dialog.props.title, 'Plan.pdf');
    const controls = nodes(dialog);
    assert.equal(controls.find((node) => node.props.download)?.props.href, url);
    assert.doesNotMatch(text(dialog), /Edytuj dane/);
    return controls;
  };
  app.failWith({ message: 'Błąd odczytu.' });
  assert.ok(render().some((node) => node.props.role === 'status'));
  app.effects();
  await new Promise((resolve) => setImmediate(resolve));
  const failed = render();
  assert.equal(text(failed.find((node) => node.props.role === 'alert')), 'Błąd odczytu.');
  app.succeedWith({ preview: { kind: 'pdf' }, content_url: url + 'content/' });
  failed
    .find((node) => node.type === 'button' && text(node) === 'Spróbuj ponownie')
    .props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  const loaded = render();
  assert.equal(loaded.find((node) => node.type === 'iframe').props.src, url + 'content/');
  assert.ok(!loaded.some((node) => node.props.role === 'alert'));
});

for (const readOnly of [true, false]) {
  test(`calendar creation affordances respect read_only=${readOnly} in month, week and day`, () => {
    const app = harness();
    const props = {
      csrfToken: 'token',
      initial: {
        api_url: '/api/',
        read_only: readOnly,
        data: {
          config: {
            initialYear: 2026,
            initialMonth: 11,
            initialDay: 5,
            initialEventId: null,
            urls: { events: '/events/', create: '/events/new/' },
          },
        },
      },
    };
    let tree = app.render('CalendarPage', props);
    for (const label of ['Miesiąc', 'Tydzień', 'Dzień']) {
      const view = nodes(tree).find((node) => node.type === 'button' && text(node) === label);
      assert.ok(view, `${label} remains accessible in read-only mode`);
      assert.ok(!view.props.disabled);
      view.props.onClick();
      tree = app.render('CalendarPage', props);
      const creation = nodes(tree).filter(
        (node) =>
          node.type === 'button' &&
          (/^Dodaj (całodzienne )?wydarzenie:/.test(node.props['aria-label'] || '') ||
            text(node) === 'Nowe wydarzenie'),
      );
      assert.ok(creation.length > 2);
      assert.ok(creation.every((node) => node.props.disabled === readOnly));
    }
    if (readOnly) assert.doesNotMatch(text(tree), /Dodaj wydarzenie i zaplanuj ten dzień/);
  });
}

for (const field of ['title', 'description', 'start', 'end', 'all_day', 'color', null]) {
  test(`calendar failed save connects ${field || 'general'} error and restores usable focus`, async () => {
    const app = harness();
    app.failWith({
      error: 'Sprawdź formularz.',
      errors: field ? { [field]: ['Popraw wartość.'] } : {},
    });
    const props = {
      event: null,
      date: new Date(2026, 10, 5, 9),
      api: '/api/',
      csrfToken: 'token',
      urls: { create: '/events/new/', update: '', delete: '' },
      onClose() {},
      onSaved() {
        assert.fail('Validation failure must not close the editor');
      },
    };
    let tree = app.render('EventEditor', props);
    const form = nodes(tree).find((node) => node.type === 'form');
    let focused = '';
    const invalidControl = { focus: () => (focused = 'field') };
    form.ref.current = {
      values: { title: 'Plan', start: '2026-11-05T09:00', end: '2026-11-05T10:00' },
      querySelector: () => (field ? invalidControl : null),
    };
    await form.props.onSubmit({ preventDefault() {} });
    tree = app.render('EventEditor', props);
    const summary = nodes(tree).find((node) => node.props.tabIndex === -1);
    assert.ok(summary);
    summary.ref.current = { focus: () => (focused = 'summary') };
    if (field) {
      const control = nodes(tree).find(
        (node) =>
          (node.type === 'input' && node.props.name === field) ||
          (node.type === 'textarea' && node.props.name === field),
      );
      const attributes = control.props;
      assert.equal(attributes['aria-invalid'], true);
      const description = nodes(tree).find(
        (node) => node.props.id === attributes['aria-describedby'],
      );
      assert.equal(text(description), 'Popraw wartość.');
    }
    app.effects();
    assert.equal(focused, field ? 'field' : 'summary');
  });
}

for (const field of ['files', 'color', null]) {
  test(`document validation links the ${field || 'general'} error and focuses the right target`, async () => {
    const app = harness();
    const schema = (errors = []) => ({
      errors: [],
      fields: field
        ? [
            {
              id: `id_${field}`,
              name: field,
              label: field === 'files' ? 'Pliki' : 'Kolor ikony',
              type: field === 'files' ? 'file' : 'color',
              attrs: {},
              errors,
            },
          ]
        : [],
    });
    const props = {
      api: '/api/',
      token: 'token',
      data: {
        form: schema(),
        title: 'Dokumenty',
        action: '/documents/upload/',
        preview_color: '#ffb41f',
        color_kind: 'folder',
        upload: field === 'files',
      },
      onClose() {},
      onSaved() {
        assert.fail('Validation failure must not close the document form');
      },
    };
    app.failWith({ error: 'Sprawdź formularz.', data: { form: schema(['Popraw wartość.']) } });
    const tree = app.render('DocumentDialog', props);
    const form = nodes(tree).find((node) => node.type === 'form');
    const control = {
      closest: () => null,
      matches: () => false,
      getClientRects: () => [{}],
      focus: () => (app.document.activeElement = control),
    };
    form.ref.current = {
      addEventListener() {},
      querySelectorAll: () => (field ? [control] : []),
    };
    await form.props.onSubmit({ preventDefault() {} });
    const failed = nodes(app.render('DocumentDialog', props));
    const summary = failed.find(
      (node) => node.props.role === 'alert' && node.props.tabIndex === -1,
    );
    const summaryTarget = { focus: () => (app.document.activeElement = summaryTarget) };
    summary.ref.current = summaryTarget;
    if (field) {
      const invalid = failed.find((node) => node.type === 'input' && node.props.name === field);
      assert.equal(invalid.props['aria-invalid'], true);
      assert.ok(invalid.props['aria-describedby'].split(' ').includes(`id_${field}_error`));
      assert.equal(
        text(failed.find((node) => node.props.id === `id_${field}_error`)),
        'Popraw wartość.',
      );
    }
    app.effects();
    assert.equal(app.document.activeElement, field ? control : summaryTarget);
  });
}

test('document upload keeps the native file list in sync across picks, drops, paste and removal', () => {
  const app = harness();
  const field = {
    id: 'id_files',
    name: 'files',
    type: 'file',
    multiple: true,
    attrs: {},
    errors: [],
  };
  const data = { upload: true, max_files: 5, form: { fields: [field], errors: [] } };
  const render = () => nodes(app.render('DocumentDialog', { data }));
  const form = () => render().find((node) => node.type === 'form').props;
  const picker = render().find((node) => node.type === 'input');
  const input = { files: [], focus: () => (app.document.activeElement = input) };
  picker.ref.current = input;
  assert.equal(picker.props.multiple, true);
  const choose = (...files) => {
    input.files = files;
    render()
      .find((node) => node.type === 'input')
      .props.onChange({ currentTarget: input });
  };
  const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'].map((name) => new File([name], name));
  choose(files[0], files[1]);
  choose(files[2]);
  form().onDrop({
    preventDefault() {},
    stopPropagation() {},
    dataTransfer: { types: ['Files'], files: [files[3]], items: [] },
  });
  form().onPaste({ preventDefault() {}, clipboardData: { files: [files[4]] } });
  assert.deepEqual(input.files, files);
  choose(new File(['extra'], 'extra.txt'));
  assert.deepEqual(input.files, files);
  assert.match(text(render().find((node) => node.props.role === 'alert')), /maksymalnie 5 plików/);

  const remove = (file) =>
    render()
      .find((node) => node.props['aria-label'] === `Usuń oczekujący plik ${file.name}`)
      .props.onClick();
  remove(files[1]);
  assert.deepEqual(input.files, [files[0], ...files.slice(2)]);
  assert.ok(!render().some((node) => node.props.role === 'alert'));
  for (const file of [...input.files]) remove(file);
  assert.deepEqual(input.files, []);
  assert.ok(!render().some((node) => node.props['aria-label'] === 'Wybrane pliki'));
  assert.equal(app.document.activeElement, input);
  assert.equal(app.render('DocumentDialog', { data }).props.dirty, false);
});

test('workspace field errors remain beside and associated with each invalid control', () => {
  const app = harness();
  const tree = app.render('SettingsFields', {
    schema: {
      fields: [
        { name: 'name', errors: ['Nazwa jest zajęta.'] },
        { name: 'description', errors: ['Opis jest za długi.'] },
        {
          name: 'enabled_modules',
          label: 'Moduły',
          errors: ['Wybierz dostępny moduł.'],
          value: [],
          choices: [{ value: 'spaces', label: 'Przestrzenie', description: 'Zadania' }],
        },
      ],
    },
    id: 'workspace-create-form',
    name: 'Zespół',
    description: 'Opis',
    setName() {},
    setDescription() {},
  });
  for (const name of ['name', 'description', 'enabled_modules']) {
    const control = nodes(tree).find((node) => node.props.name === name);
    assert.equal(control.props['aria-invalid'], true);
    const descriptions = control.props['aria-describedby'].split(' ');
    assert.ok(
      descriptions.some((id) =>
        nodes(tree).some((node) => node.props.id === id && node.props.role === 'alert'),
      ),
    );
  }
});
