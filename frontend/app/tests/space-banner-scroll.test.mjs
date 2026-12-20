import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/spaces/bannerScroll.ts', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
});

function pane(selector, scrollTop = 0, range = 900) {
  return {
    matches: (selectors) => selectors.split(',').includes(selector),
    isConnected: true,
    clientHeight: 600,
    scrollHeight: 600 + range,
    scrollTop,
  };
}

function watch(...panes) {
  const module = { exports: {} };
  const changes = [];
  let resize, scroll;
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    getComputedStyle: () => ({ getPropertyValue: () => '46px' }),
    ResizeObserver: class {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        resize = this.callback;
      }
      disconnect() {
        resize = undefined;
      }
    },
  });
  const page = {
    querySelectorAll: (selector) => panes.filter((p) => p.isConnected && p.matches(selector)),
    addEventListener(type, handler, options) {
      assert.equal(type, 'scroll');
      assert.ok(options.capture && options.passive);
      scroll = handler;
    },
    removeEventListener(type, handler, capture) {
      if (type === 'scroll' && capture && handler === scroll) scroll = undefined;
    },
  };
  const header = { closest: () => page, offsetHeight: 220 };
  const dispose = module.exports.watchSpaceBanner(header, (compact) => changes.push(compact));
  return {
    changes,
    scroll(target, top) {
      target.scrollTop = top;
      scroll?.({ target });
    },
    remove(target) {
      target.isConnected = false;
      resize?.();
    },
    dispose,
  };
}

test('only vertical content scrolling past the threshold collapses the space banner', () => {
  const list = pane('.work-content');
  const view = watch(list);
  view.scroll(pane('.tasks-modal__body'), 300);
  view.scroll(pane('.app-page-tabs'), 0);
  view.scroll(list, 16);
  assert.deepEqual(view.changes, [false]);
  for (const top of [32, 250, 12, 1, 0]) view.scroll(list, top);
  assert.deepEqual(view.changes, [false, true, false]);
});

test('a short last page keeps the banner when shrinking would eliminate scrolling', () => {
  const list = pane('.work-content', 0, 174);
  const view = watch(list);
  view.scroll(list, 174);
  assert.deepEqual(view.changes, [false]);
});

test('a restored position and independent board columns keep the banner compact until all reach the top', () => {
  const first = pane('.tasks-kanban-column__list', 200);
  const second = pane('.tasks-kanban-column__list');
  const view = watch(first, second);
  view.scroll(second, 140);
  view.scroll(first, 0);
  assert.deepEqual(view.changes, [true]);
  view.remove(second);
  assert.deepEqual(view.changes, [true, false]);
  view.scroll(first, 180);
  view.dispose();
  view.scroll(first, 0);
  view.remove(first);
  assert.deepEqual(view.changes, [true, false, true]);
});
