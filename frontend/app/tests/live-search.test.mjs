import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/shared/liveSearch.ts', import.meta.url).pathname],
  platform: 'node',
  format: 'cjs',
  write: false,
});

function harness() {
  const timers = new Map(),
    module = { exports: {} };
  class Input {}
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    HTMLInputElement: Input,
    setTimeout(callback, delay) {
      assert.equal(delay, 300);
      timers.set(callback, callback);
      return callback;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  });
  const form = {
    submitCount: 0,
    isConnected: true,
    requestSubmit() {
      this.submitCount++;
    },
  };
  const event = {
    target: Object.assign(new Input(), { name: 'q', form }),
    currentTarget: form,
    nativeEvent: { isComposing: false },
  };
  return {
    form,
    event,
    ...module.exports.liveSearch,
    flush() {
      for (const fn of timers.values()) fn();
      timers.clear();
    },
  };
}

test('typing in the toolbar submits only the latest phrase once, and Enter cancels the queued submission', () => {
  const app = harness();
  app.onInput(app.event);
  app.onInput(app.event);
  app.flush();
  assert.equal(app.form.submitCount, 1);
  app.onInput(app.event);
  app.onSubmitCapture(app.event);
  app.flush();
  assert.equal(app.form.submitCount, 1);
});

test('filter inputs and IME drafts do not trigger searches, and leaving a screen prevents deferred submission', () => {
  const app = harness();
  app.event.target.name = 'status';
  app.onInput(app.event);
  app.flush();
  app.event.target.name = 'q';
  app.event.nativeEvent.isComposing = true;
  app.onInput(app.event);
  app.flush();
  assert.equal(app.form.submitCount, 0);
  app.event.nativeEvent.isComposing = false;
  app.onCompositionEnd(app.event);
  app.flush();
  assert.equal(app.form.submitCount, 1);
  app.onInput(app.event);
  app.form.isConnected = false;
  app.flush();
  assert.equal(app.form.submitCount, 1);
});
