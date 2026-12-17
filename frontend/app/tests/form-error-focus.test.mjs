import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/forms/FormDialog.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const require = createRequire(import.meta.url);

function find(node, predicate) {
  if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
  if (!node?.props) return undefined;
  return predicate(node) ? node : find(node.props.children, predicate);
}

class FormInput {
  constructor(name) {
    this.name = name;
    this.value = '';
  }

  setSelectionRange(start, end, direction) {
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionDirection = direction;
  }
}

// Execute the real request/error callback and then its scheduled focus after React commits.
function harness(invalid = [], formOptions = {}) {
  const hooks = [];
  const frames = [];
  const document = { activeElement: null };
  let cursor = 0;
  let saved = 0;
  let requests = 0;
  const summary = { focus: () => (document.activeElement = summary) };
  const name = { focus: () => (document.activeElement = name) };
  const card = { focus: () => (document.activeElement = card) };
  const body = { scrollTop: 200, querySelector: () => name };
  const form = {
    querySelectorAll: () => invalid,
    querySelector: (selector) =>
      ({ '.tasks-modal__body': body, '[data-space-template][aria-pressed="true"]': card })[
        selector
      ],
  };
  const useState = (initial) => {
    const index = cursor++;
    if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks[index], (value) => (hooks[index] = value)];
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) =>
      name === 'react'
        ? {
            ...require(name),
            useState,
            useId: () => 'form-id',
            useRef: (initial) => useState(() => ({ current: initial }))[0],
            useEffect() {},
            useLayoutEffect() {},
          }
        : require(name),
    document,
    requestAnimationFrame: (callback) => frames.push(callback),
    AbortController,
    AbortSignal,
    URL,
    FormData: class {},
    HTMLInputElement: FormInput,
    location: { origin: 'https://ancore.test' },
    fetch: async () => {
      requests++;
      return {
        ok: false,
        status: 503,
        headers: { get: () => 'application/json' },
        json: async () => ({ error: 'Zapis jest chwilowo niedostępny. Spróbuj ponownie.' }),
      };
    },
  });
  function render() {
    cursor = 0;
    const tree = module.exports.EmbeddedForm({
      data: {
        action: '/spaces/create/',
        return_url: '/spaces/',
        form: { fields: [], errors: [], bound: false, submit_label: 'Zapisz', ...formOptions },
      },
      api: '/api/v1/page/',
      csrfToken: 'test-csrf',
      onSaved: () => saved++,
      onStateChange() {},
    });
    tree.ref.current = form;
    const error = find(tree, (node) => node.props.role === 'alert');
    if (error) error.ref.current = summary;
    return { tree, error };
  }
  const focusable = (options = {}) => {
    const element = {
      closest: (selector) =>
        selector === '[hidden], [inert]'
          ? options.hidden
          : options.button
            ? { querySelector: () => options.button }
            : null,
      matches: () => !!options.disabled,
      getClientRects: () => (options.invisible ? [] : [{}]),
      focus: () => (document.activeElement = element),
    };
    return element;
  };
  return {
    document,
    summary,
    focusable,
    name,
    card,
    render,
    get requests() {
      return requests;
    },
    runFrames: () => frames.splice(0).forEach((callback) => callback()),
    async failSave() {
      const { tree } = render();
      await tree.props.onSubmit({ preventDefault() {} });
      const result = render();
      frames.forEach((callback) => callback());
      assert.equal(saved, 0);
      assert.equal(result.tree.props['aria-busy'], false);
      return result;
    },
  };
}

test('changing the space template returns focus to the selected card without enabling submit', async () => {
  const app = harness([], {
    templates: [{ key: 'scrum', label: 'Scrum', kind: 'software' }],
  });
  const selectedCard = (tree) =>
    find(tree, (node) => node.props['data-space-template'] === 'scrum');

  const first = app.render().tree;
  selectedCard(first).props.onClick();
  const details = app.render().tree;
  app.runFrames();
  assert.equal(app.document.activeElement, app.name);
  assert.equal(
    find(details, (node) => node.props.type === 'submit').props.children,
    'Utwórz przestrzeń',
  );

  find(details, (node) => node.props.children === 'Zmień szablon').props.onClick();
  const picker = app.render().tree;
  app.runFrames();
  assert.equal(app.document.activeElement, app.card);
  assert.equal(selectedCard(picker).props['aria-pressed'], true);
  assert.equal(
    find(picker, (node) => node.props.type === 'submit'),
    undefined,
  );
  await picker.props.onSubmit({ preventDefault() {} });
  assert.equal(app.requests, 0);
});

async function catalogForm({ prefix = '', source = 'name', field = 'key', taken } = {}) {
  const name = new FormInput(prefix + source);
  const key = new FormInput(prefix + field);
  key.dataset = { catalogKey: 'S', catalogKeyName: source };
  name.matches = () => false;
  key.matches = (selector) => selector === 'input[data-catalog-key]';
  const form = {
    querySelectorAll: () => [key],
    dataset: { catalogKeyTaken: taken },
    elements: { namedItem: (field) => (field === name.name ? name : null) },
  };
  name.form = key.form = form;
  const listeners = {};
  const document = {
    querySelectorAll: form.querySelectorAll,
    addEventListener: (event, listener) => (listeners[event] = listener),
  };
  const adapter = await readFile(
    new URL('../../../static/js/catalog-keys.js', import.meta.url),
    'utf8',
  );
  vm.runInNewContext(adapter, { document, HTMLInputElement: FormInput });
  const typeValue = (target, value) => {
    target.value = value;
    listeners.input({ target });
  };
  const submittedKey = () => {
    const formData = new Map([[key.name, key.value]]);
    listeners.formdata({ target: form, formData });
    return formData.get(key.name);
  };
  return { name, key, typeValue, submittedKey };
}

test('catalog forms preview an uppercase key and submit manual overrides', async () => {
  const { name, key, typeValue, submittedKey } = await catalogForm();

  typeValue(name, '24 Żółć Łódź 7');
  assert.equal(key.value, 'ZL');
  assert.equal(submittedKey(), '');
  typeValue(name, 'Długa nazwa przestrzeni');
  assert.equal(key.value, 'DNP');

  key.setSelectionRange(2, 2, 'none');
  typeValue(key, 'nß');
  assert.equal(key.value, 'NSS');
  assert.equal(key.selectionStart, 3);
  typeValue(name, 'Nowa nazwa');
  assert.equal(submittedKey(), 'NSS');

  typeValue(key, '');
  typeValue(name, 'A');
  assert.equal(key.value, '');
  typeValue(name, '123');
  assert.equal(key.value, 'JD');
  assert.equal(submittedKey(), '');
});

test('tags leave allocation to Django and configuration drafts use free keys immediately', async () => {
  const tag = await catalogForm({ field: 'code' });
  tag.typeValue(tag.name, 'Żółć Łąka');
  assert.equal(tag.key.value, 'ZL');
  assert.equal(tag.submittedKey(), '');
  const { name, key, typeValue, submittedKey } = await catalogForm({
    prefix: 'statuses-6-',
    source: 'label',
    taken: 'MAR MARK zl I',
  });
  for (const [label, expected] of [
    ['Żółć Łąka', 'ZLO'],
    ['Marketing', 'MARKE'],
    ['Do sprawdzenia', 'DS'],
    ['IT', 'A'],
    ['🎉🎉', 'S'],
  ]) {
    typeValue(name, label);
    assert.equal(key.value, expected);
    assert.equal(submittedKey(), expected);
  }
  typeValue(key, 'alt');
  typeValue(name, 'Marketing');
  assert.equal(submittedKey(), 'ALT');
  typeValue(key, '');
  assert.equal(submittedKey(), 'MARKE');
});

test('a failed save without a field error moves focus to the visible error message', async () => {
  const app = harness();
  const { error } = await app.failSave();
  assert.equal(error.props.tabIndex, -1);
  assert.equal(error.props.children, 'Zapis jest chwilowo niedostępny. Spróbuj ponownie.');
  assert.equal(app.document.activeElement, app.summary);
});

test('focus skips hidden and disabled errors and reaches the custom select button', async () => {
  const invalid = [];
  const app = harness(invalid);
  const button = app.focusable();
  invalid.push(
    app.focusable({ hidden: {} }),
    app.focusable({ disabled: true }),
    app.focusable({ invisible: true }),
    app.focusable({ button }),
  );
  await app.failSave();
  assert.equal(app.document.activeElement, button);
});

test('an invalid checkbox is directly focusable and errors in a hidden section fall back to the summary', async () => {
  const invalid = [];
  const app = harness(invalid);
  const checkbox = app.focusable();
  invalid.push(checkbox);
  await app.failSave();
  assert.equal(app.document.activeElement, checkbox);
  invalid.splice(0, 1, app.focusable({ hidden: {} }));
  await app.failSave();
  assert.equal(app.document.activeElement, app.summary);
});
