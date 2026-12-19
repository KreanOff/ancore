import * as i18n from '../src/shared/i18n.ts';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const require = createRequire(import.meta.url);
const key = 'ancore:sticky-note:v2:user:1';

function elements(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(elements);
  return [tree, ...elements(tree.props?.children)];
}

// Each mounted shell or Sticker has independent hooks and browser events.
function mount(name, props, { storage, nextShell } = {}) {
  const slots = [],
    effects = [];
  let cursor = 0,
    mounted = false;
  const window = new EventTarget();
  const notifications = [];
  window.showNotification = (message) => notifications.push(message);
  const document = Object.assign(new EventTarget(), {
    body: { classList: { remove() {} } },
    getElementById: () => ({}),
    documentElement: {},
    querySelector: () => null,
  });
  const hooks = {
    ...require('react'),
    useEffect(effect) {
      if (!mounted) effects.push(effect);
    },
    useCallback: (fn) => fn,
    useRef(current) {
      return (slots[cursor++] ??= { current });
    },
    useState(initial) {
      const i = cursor++;
      if (!mounted) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [
        slots[i],
        (next) => {
          slots[i] = typeof next === 'function' ? next(slots[i]) : next;
        },
      ];
    },
  };
  const imports = {
    '../shared/i18n': i18n,
    react: hooks,
    'react-dom': { createPortal: (element) => element, flushSync: (fn) => fn() },
    'react/jsx-runtime': require('react/jsx-runtime'),
    './navigation': { startNavigation: () => () => {} },
    './useShellLayout': { useShellLayout: () => ({}) },
    '../shared/api': { request: async () => nextShell, errorMessage: String },
    '../shared/page': { pageRequest: async () => ({ favorite: true }) },
  };
  const module = { exports: {} };
  const source = readFileSync(new URL('../src/shell/' + name + '.tsx', import.meta.url), 'utf8');
  const { code } = transformSync(source, { loader: 'tsx', jsx: 'automatic', format: 'cjs' });
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (id) => imports[id] ?? { __esModule: true, default: id, Icon: 'svg', Avatar: 'span' },
    AbortController,
    CustomEvent,
    document,
    window,
    localStorage: storage,
    location: new URL('https://ancore.test/filters/'),
    requestAnimationFrame: (fn) => fn(),
    innerHeight: 900,
    innerWidth: 1400,
    getComputedStyle: () => ({ zoom: '1' }),
  });
  function render() {
    cursor = 0;
    return elements(module.exports.default(props));
  }
  render();
  mounted = true;
  const cleanup = effects.map((effect) => effect());
  return {
    window,
    notifications,
    find: (type) => render().find((node) => node.type === type).props,
    unmount: () => cleanup.forEach((dispose) => dispose?.()),
  };
}

function notes() {
  const values = new Map([[key, JSON.stringify({ text: 'A', open: true, width: 345 })]]);
  const storage = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
  };
  return {
    tab: (user = '1') => mount('Sticker', { user }, { storage }),
    text: () => JSON.parse(storage.getItem(key)).text,
    notify: (tab) =>
      tab.window.dispatchEvent(
        Object.assign(new Event('storage'), { key, newValue: storage.getItem(key) }),
      ),
  };
}

test('a stale window can resize or close the Sticker without reverting newer text', () => {
  const { tab, text } = notes();
  const editor = tab(),
    other = tab();
  assert.equal(editor.find('textarea').value, 'A');
  editor.find('textarea').onChange({ target: { value: 'B' } });
  assert.equal(tab().find('section').style.width, 345);
  other.window.dispatchEvent(new Event('resize'));
  other.find('button').onClick();
  assert.equal(text(), 'B');
  const reopened = tab();
  assert.equal(reopened.find('section').hidden, true);
  assert.equal(reopened.find('textarea').value, 'B');
});

test('Sticker text follows the same account across tabs without changing the local layout', () => {
  const { tab, notify } = notes();
  const editor = tab(),
    other = tab(),
    differentUser = tab('2');
  other.find('button').onClick();
  editor.find('textarea').onChange({ target: { value: 'B' } });
  notify(other);
  notify(differentUser);
  assert.equal(other.find('textarea').value, 'B');
  assert.equal(other.find('section').hidden, true);
  assert.equal(differentUser.find('textarea').value, '');
  other.unmount();
  assert.equal(getEventListeners(other.window, 'storage').length, 0);
  editor.find('textarea').onChange({ target: { value: '' } });
  assert.equal(tab().find('textarea').value, '');
});

test('Sticker is editable in memory when the browser blocks storage', () => {
  const app = mount('Sticker', { user: '1' });
  app.find('button').onClick();
  app.find('textarea').onChange({ target: { value: 'Draft' } });
  app.window.dispatchEvent(new Event('resize'));
  assert.equal(app.find('textarea').value, 'Draft');
});

test('a favorite refresh accepts a newly enabled collection and keeps the current item active', async () => {
  const filter = { id: '1', favorite_url: '/filters/1/favorite/', active: true };
  const shell = {
    account_id: '1',
    workplace_id: '1',
    refresh_url: '/api/v1/shell/',
    profile: {},
    links: {},
    collections: [{ key: 'filters', starred: [], recent: [filter] }],
  };
  const nextShell = {
    ...shell,
    collections: [
      { key: 'filters', starred: [{ ...filter, active: false }], recent: [] },
      { key: 'spaces', starred: [], recent: [{ id: '1', active: false }] },
    ],
  };
  const app = mount('Shell', { config: { shell, api_url: '/api/v1/page/' } }, { nextShell });
  app.find('./TopNavigation').star(filter);
  await new Promise(setImmediate);
  assert.deepEqual(app.notifications, []);
  const [filters, spaces] = app.find('./TopNavigation').data.collections;
  assert.equal(filters.starred[0].active, true);
  assert.equal(spaces.key, 'spaces');
  assert.equal(spaces.recent[0].active, false);
});

test('the shell brand opens For you in the same Workspace with or without a default dashboard', () => {
  const url = '/workplaces/w_test/for-you/';
  for (const default_pulpit_url of ['/workplaces/w_test/dashboards/default/', '']) {
    const shell = { profile: {}, default_pulpit_url, links: { 'for-you': { url } } };
    const app = mount('Shell', { config: { shell } });
    assert.equal(app.find('a').href, url);
  }
});
