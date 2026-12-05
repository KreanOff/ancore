import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { TaskWorkflowActions, TaskWorkflowStatus } from './src/tasks/TaskWorkflow';
      export const render = item => renderToStaticMarkup(React.createElement(TaskWorkflowStatus, {item}));
      export const renderActions = props => renderToStaticMarkup(React.createElement(TaskWorkflowActions, props));`,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const module = { exports: {} };
vm.runInNewContext(bundle.outputFiles[0].text, {
  module,
  exports: module.exports,
  require: createRequire(import.meta.url),
  TextEncoder,
  TextDecoder,
  Buffer,
  console,
  process,
  setTimeout,
  clearTimeout,
  setImmediate,
});
test('the confirmed stage stays a read-only value separate from the transition buttons', () => {
  const html = module.exports.render({
    status: 'new',
    status_label: 'Do zrobienia',
    category: 'new',
    status_color: '#c18a34',
    status_icon: 'circle-dashed',
    transitions: [{ key: 'in_progress', label: 'W toku', category: 'in_progress' }],
  });
  assert.match(html, /Bieżący etap: Do zrobienia/);
  assert.match(html, /class="tasks-status-badge"[^>]*--tasks-status-color:#c18a34/);
  assert.doesNotMatch(html, /<button|<select|Dostępne przejścia|W toku/);
});

test('the task preview offers the configured transition in its status color and shows progress', () => {
  const item = {
    transitions: [
      {
        key: 'in_progress',
        label: 'W toku',
        category: 'in_progress',
        color: '#c18a34',
        icon: 'clock',
      },
    ],
  };
  const html = module.exports.renderActions({ item, disabled: true, pendingStatus: 'in_progress' });
  assert.match(
    html,
    /task-workflow__transition tasks-status-badge[^>]*--tasks-status-color:#c18a34/,
  );
  assert.match(html, /disabled=""[^>]*aria-label="Przejdź do: W toku"/);
  assert.match(html, /Zapisywanie zmiany etapu na W toku/);
  assert.equal((html.match(/<button/g) || []).length, 1);
});
