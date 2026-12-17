import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const source = await readFile(
  new URL('../../../static/js/custom-select.js', import.meta.url),
  'utf8',
);

// Keep the real refresh, menu construction and delegated keyboard event handlers.
function picker() {
  const listeners = {};
  const window = {};
  const document = {
    readyState: 'loading',
    createElement: () => new Element(),
    addEventListener: (key, fn) => (listeners[key] = fn),
    querySelectorAll: () => [],
  };
  class Element {
    attrs = new Map();
    dataset = {};
    style = { setProperty() {} };
    classes = new Set();
    classList = {
      contains: (name) => this.classes.has(name),
      add: (name) => this.classes.add(name),
      toggle: (name, value) => (value ? this.classes.add(name) : this.classes.delete(name)),
    };
    getAttribute = (name) => this.attrs.get(name) ?? null;
    setAttribute = (name, value) => this.attrs.set(name, value);
    removeAttribute = (name) => this.attrs.delete(name);
    querySelector = () => null;
    matches = () => false;
    closest = () => wrapper;
    focus = () => (document.activeElement = this);
    scrollIntoView = () => (document.scrolled = this);
    append() {}
  }
  const wrapper = new Element();
  const toggle = new Element();
  const menu = new Element();
  const select = new Element();
  const list = {
    children: [],
    set textContent(value) {
      assert.equal(value, '');
      this.children = [];
    },
    appendChild(node) {
      this.children.push(node);
    },
  };
  select.name = 'task_type';
  select.options = ['Pierwszy', 'Drugi', 'Trzeci'].map((textContent, i) => ({
    textContent,
    selected: i === 1,
  }));
  select.selectedOptions = [select.options[1]];
  const parts = {
    'select[data-ancore-custom-select-source]': select,
    '[data-ancore-custom-select-toggle]': toggle,
    '[data-ancore-custom-select-label]': new Element(),
    '[data-ancore-custom-select-menu]': menu,
    '[data-ancore-custom-select-list]': list,
  };
  toggle.matches = (selector) => parts[selector] === toggle;
  wrapper.matches = (selector) => selector === '[data-ancore-custom-select]';
  wrapper.querySelector = (selector) => parts[selector] ?? null;
  wrapper.querySelectorAll = menu.querySelectorAll = (selector) =>
    selector.startsWith('[data-ancore-custom-select-option]')
      ? list.children.filter((node) => node.getAttribute('role') === 'option')
      : [];
  vm.runInNewContext(source, { window, document, Element });
  const refresh = () => window.AncoreCustomSelect.refresh(wrapper);
  refresh();
  return {
    document,
    list,
    refresh,
    select,
    toggle,
    open(key) {
      toggle.focus();
      listeners.keydown({ key, target: toggle, preventDefault() {} });
    },
  };
}

for (const [key, index] of [
  ['ArrowDown', 2],
  ['ArrowUp', 0],
  ['Enter', 1],
]) {
  test(`${key} on a closed select focuses and reveals a live option after the menu is rebuilt`, () => {
    const app = picker();
    const previous = app.list.children[index];
    app.open(key);
    const current = app.list.children[index];
    assert.notEqual(current, previous);
    assert.equal(app.document.activeElement, current);
    assert.equal(app.document.scrolled, current);
  });
}

test('the visible select button follows field validation and description changes', () => {
  const { select, toggle, refresh } = picker();
  select.setAttribute('aria-invalid', 'true');
  select.setAttribute('aria-describedby', 'type_help type_error');
  refresh();
  assert.equal(toggle.getAttribute('aria-invalid'), 'true');
  assert.equal(toggle.getAttribute('aria-describedby'), 'type_help type_error');
  select.setAttribute('aria-invalid', 'false');
  select.removeAttribute('aria-describedby');
  refresh();
  assert.equal(toggle.getAttribute('aria-invalid'), 'false');
  assert.equal(toggle.getAttribute('aria-describedby'), null);
});
