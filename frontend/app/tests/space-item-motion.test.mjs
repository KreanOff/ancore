import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [new URL('../src/spaces/useItemMotion.ts', import.meta.url).pathname],
  bundle: true,
  format: 'cjs',
  external: ['react'],
  write: false,
});

// The permanent slot comes first in the DOM, so it wins ties with a card's flex order.
function board(reduced = false) {
  const frames = new Map();
  const document = new EventTarget(),
    window = new EventTarget();
  const app = { document, window, cancelled: 0, animations: [] };
  let frameId = 0,
    hovered;
  const requestAnimationFrame = (fn) => {
    frames.set(++frameId, fn);
    return frameId;
  };
  app.frame = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((fn) => fn(frameId * 16));
  };
  class Element {
    children = [];
    dataset = {};
    attributes = [];
    style = {};
    classes = new Set();
    classList = {
      contains: (name) => this.classes.has(name),
      add: (...names) => names.forEach((name) => this.classes.add(name)),
      remove: (...names) => names.forEach((name) => this.classes.delete(name)),
    };
    parentElement = null;
    scrollTop = 0;
    scrollLeft = 0;
    reads = 0;
    constructor(name = '', left = 0, width = 300, height = 60) {
      this.left = left;
      this.className = name;
      this.classes.add(name);
      this.offsetWidth = this.clientWidth = this.scrollWidth = width;
      this.offsetHeight = this.clientHeight = this.scrollHeight = height;
    }
    setAttribute() {}
    removeAttribute() {}
    cloneNode = () => new Element();
    get visible() {
      return this.className !== 'work-board-slot' || this.style.display === 'block';
    }
    get offsetTop() {
      const siblings = this.parentElement?.children || [];
      const order = (node) => Number(node.style.order || 0);
      const rows = siblings.filter((row) => row.visible).sort((a, b) => order(a) - order(b));
      return rows.slice(0, rows.indexOf(this)).reduce((sum, row) => sum + row.offsetHeight, 0);
    }
    get isConnected() {
      return !!this.parentElement;
    }
    get firstElementChild() {
      return this.children[0] ?? null;
    }
    get lastElementChild() {
      return this.children.at(-1) ?? null;
    }
    getBoundingClientRect() {
      this.reads++;
      if (!this.visible) return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
      const { offsetWidth: width, offsetHeight: height } = this;
      const card = this.parentElement?.className === 'tasks-issue-list';
      const left = card ? this.parentElement.left : this.left;
      const top = 90 + (card ? this.offsetTop - (this.parentElement?.scrollTop ?? 0) : 0);
      return { top, bottom: top + height, left, right: left + width, width, height };
    }
    append = (...nodes) => nodes.forEach((node) => this.insertBefore(node, null));
    insertBefore(node, before) {
      node.remove();
      this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
      node.parentElement = this;
    }
    remove() {
      const siblings = this.parentElement?.children;
      if (siblings) siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
    compareDocumentPosition = (node) => (this.offsetTop < node.offsetTop ? 4 : 2);
    contains = (node) => this === node || this.children.some((child) => child.contains(node));
    matches(selector) {
      if (selector === '[data-work-motion-item]') return !!this.dataset.workMotionItem;
      if (selector === '[data-work-drop-group]') return !!this.dataset.workDropGroup;
      return selector.split(', ').includes('.' + this.className);
    }
    closest(selector) {
      return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null);
    }
    querySelectorAll(selector) {
      return this.children.flatMap((node) => [
        ...(node.matches(selector) ? [node] : []),
        ...node.querySelectorAll(selector),
      ]);
    }
    querySelector = (selector) => this.querySelectorAll(selector)[0] ?? null;
    animate() {
      const animation = { cancel: () => (animation.cancelled = true) };
      app.animations.push(animation);
      return animation;
    }
  }
  const root = new Element('tasks-kanban-board', 0, 900, 360);
  const [origin, target, idle] = ['new', 'review', 'done'].map((group, i) => {
    const column = new Element('tasks-kanban-column', i * 300, 300, 360);
    const list = new Element('tasks-issue-list', column.left, 300, 360);
    list.append(new Element('work-board-slot'));
    column.dataset.workDropGroup = group;
    root.append(column);
    column.append(list);
    return list;
  });
  const [source, a, b, foreign] = [60, 44, 90, 60].map((height, index) => {
    const card = new Element('work-sprint-card', 0, 300, height);
    card.dataset.workMotionItem = String(index + 1);
    card.style.order = index === 1 ? '-2' : '-1';
    return card;
  });
  const slot = target.firstElementChild;
  const more = new Element('app-load-more');
  origin.append(source);
  target.append(a, b, more);
  idle.append(foreign);
  Object.assign(document, {
    body: new Element(),
    createElement: () => new Element(),
    elementFromPoint: () => hovered,
  });
  window.matchMedia = () => ({ matches: reduced });
  const module = { exports: {} };
  vm.runInNewContext(outputFiles[0].text, {
    module,
    exports: module.exports,
    document,
    window,
    HTMLElement: Element,
    innerWidth: 1000,
    innerHeight: 700,
    Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
    requestAnimationFrame,
    cancelAnimationFrame: (id) => frames.delete(id),
    require: () => ({
      useRef: (current) => ({ current }),
      useLayoutEffect: (fn) => (app.layout = fn),
      useEffect: (fn) => (app.effect = fn),
    }),
  });
  const motion = module.exports.useItemMotion({ view: 'board' }, () => app.cancelled++);
  motion.root.current = root;
  app.layout();
  app.unmount = app.effect();
  hovered = source;
  const event = {
    currentTarget: source,
    target: source,
    clientX: 150,
    clientY: 120,
    dataTransfer: { setDragImage() {} },
    preventDefault() {},
  };
  assert.ok(motion.start(event));
  app.frame();
  foreign.reads = 0;
  app.over = (y) => {
    hovered = target;
    const move = { ...event, currentTarget: root, target, clientX: 450, clientY: y };
    motion.over(move);
    return move;
  };
  app.clean = () => {
    assert.equal(document.body.children.length, 0);
    assert.deepEqual(target.children, [slot, a, b, more]);
    assert.ok(!slot.visible);
    assert.ok(!source.classList.contains('is-dragging'));
    assert.ok(!target.parentElement.classList.contains('is-drag-over'));
    assert.ok(!motion.target());
    assert.equal(frames.size, 0);
  };
  return Object.assign(app, { motion, target, slot, foreign, Element });
}

test('a long scrolled column finds the next card without measuring every card above it', () => {
  const { motion, target, slot, Element, over, frame, unmount } = board();
  const more = target.lastElementChild;
  const cards = Array.from({ length: 250 }, (_, i) => {
    const card = new Element('work-sprint-card', 0, 300, i % 2 ? 80 : 40);
    card.dataset.workMotionItem = String(10 + i);
    card.style.order = String(i - 250);
    target.insertBefore(card, more);
    return card;
  });
  const [, first, second] = target.children;
  first.style.order = '-252';
  second.style.order = '-251';
  target.scrollTop = first.offsetHeight + second.offsetHeight + 100 * (40 + 80);
  over(90 + 40 + 80 + 10);
  frame();
  assert.equal(motion.target().before, 212);
  assert.equal(slot.style.order, cards[202].style.order);
  assert.ok(cards.filter((card) => card.reads > 0).length < 40);
  unmount();
});

test('the slot follows card midpoints before load more without measuring unrelated columns', () => {
  const app = board();
  app.over(162);
  app.frame();
  assert.deepEqual({ ...app.motion.target() }, { group: 'review', before: 3, after: 2 });
  assert.ok(app.slot.visible);
  assert.equal(app.slot.style.order, '-1');
  assert.equal(app.slot.offsetTop, 44);
  app.over(265);
  app.frame();
  assert.deepEqual({ ...app.motion.target() }, { group: 'review', before: null, after: 3 });
  assert.ok(app.slot.visible);
  assert.equal(app.slot.style.order, '0');
  assert.equal(app.slot.offsetTop, 134);
  assert.equal(app.foreign.reads, 0);
  app.motion.prepareDrop();
  app.clean();
  assert.equal(app.cancelled, 0);
});

test('a burst of dragovers waits for the frame and stationary cards need no further measurements', () => {
  const app = board();
  const [, first, second] = app.target.children;
  const reads = () => first.reads + second.reads;
  const initial = reads();
  app.over(106);
  app.over(162);
  assert.equal(reads(), initial);
  app.frame();
  assert.equal(app.motion.target().before, 3);
  const settled = reads();
  app.frame();
  assert.equal(reads(), settled);
  app.over(265);
  app.unmount();
  app.frame();
  app.clean();
});

test('a drop before the next animation frame uses the latest pointer position', () => {
  const app = board();
  const move = app.over(162);
  app.frame();
  assert.equal(app.motion.target().before, 3);
  const event = { ...move, currentTarget: app.target.parentElement, clientY: 265 };
  assert.deepEqual({ ...app.motion.target(event) }, { group: 'review', before: null, after: 3 });
  app.motion.prepareDrop();
  app.frame();
  app.clean();
});

test('a stationary pointer near the edge keeps scrolling only until the drag ends', () => {
  const app = board();
  app.target.scrollHeight = 900;
  app.over(445);
  app.frame();
  const first = app.target.scrollTop;
  app.frame();
  assert.ok(app.target.scrollTop > first);
  app.window.dispatchEvent(new Event('blur'));
  const stopped = app.target.scrollTop;
  app.frame();
  assert.equal(app.target.scrollTop, stopped);
  app.clean();
});

test('reduced motion keeps the drop target and skips all animations and layout snapshots', () => {
  const app = board(true);
  app.over(162);
  app.frame();
  assert.equal(app.motion.target().before, 3);
  app.motion.clearDrag();
  app.clean();
  assert.equal(app.foreign.reads, 0);
  assert.equal(app.animations.length, 0);
});

test('Escape cancels exactly once and unmount removes drag listeners and pending work', () => {
  const app = board();
  app.over(162);
  app.frame();
  app.document.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  app.document.dispatchEvent(new Event('dragend'));
  app.clean();
  assert.equal(app.cancelled, 1);
  app.unmount();
  for (const type of ['dragover', 'dragend', 'keydown', 'scroll'])
    assert.equal(getEventListeners(app.document, type).length, 0);
  assert.equal(getEventListeners(app.window, 'blur').length, 0);
  assert.equal(getEventListeners(app.window, 'resize').length, 0);
  assert.ok(app.animations.every((animation) => animation.cancelled));
});
