import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = new URL('../', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const views = [
  ['settings', 'SettingsPage', 'SettingsPage'],
  ['reports', 'ReportsView', 'ReportsView'],
  ['overview', 'Summary', 'Summary'],
  ['timeline', 'Timeline', 'TimelineView'],
];

const dynamicImports = {
  name: 'screen-imports',
  setup(build) {
    build.onResolve({ filter: /.*/ }, ({ kind, path }) =>
      kind === 'dynamic-import' ? { path, external: true } : null,
    );
  },
};

// Keep the real loaders, replacing dynamic imports with components that
// print their identity during synchronous SSR.
const bundle = await build({
  stdin: {
    contents:
      "export { default as PageApp, preloadPage } from './PageApp'; export * from './spaces/views';",
    resolveDir: `${root}src`,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  external: ['react'],
  supported: { 'dynamic-import': false },
  plugins: [dynamicImports],
});

function harness() {
  const module = { exports: {} };
  const loaded = [];
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require(path) {
      if (!path.startsWith('.')) return require(path);
      loaded.push(path);
      return () => path;
    },
  });
  return { ...module.exports, loaded };
}
const space = (view) => ({ type: 'space-detail', data: { view } });
const render = (component, initial) => renderToStaticMarkup(createElement(component, { initial }));

test('the list, board and backlog share only the detail component', async () => {
  const app = harness();
  for (const view of ['list', 'board', 'backlog']) {
    await app.preloadPage(space(view));
    assert.equal(render(app.PageApp, space(view)), './spaces/DetailPage');
  }
  assert.deepEqual(app.loaded, ['./spaces/DetailPage']);
});

for (const [view, component, file] of views) {
  test(`only the active ${view} view is ready after preload`, async () => {
    const app = harness();
    await app.preloadPage(space(view));
    assert.deepEqual(app.loaded.sort(), [`./${file}`, './spaces/DetailPage'].sort());
    assert.equal(render(app[component]), `./${file}`);
  });
}

test('concurrent navigations retain their own screen and view', async () => {
  const app = harness();
  const calendar = { type: 'calendar', data: { view: 'settings' } };
  await Promise.all([space('timeline'), calendar, space('reports')].map(app.preloadPage));
  assert.equal(render(app.PageApp, calendar), './calendar/CalendarPage');
  assert.equal(render(app.PageApp, space('reports')), './spaces/DetailPage');
  assert.equal(render(app.Timeline), './TimelineView');
  assert.equal(render(app.ReportsView), './ReportsView');
  assert.ok(!app.loaded.includes('./SettingsPage'));
});

test('the initial space list has no static path to optional views', async () => {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: ['src/main.tsx', 'src/shell/Shell.tsx', 'src/spaces/DetailPage.tsx'],
    bundle: true,
    metafile: true,
    write: false,
    outdir: 'out',
    plugins: [dynamicImports],
  });
  for (const [, , file] of views) assert.ok(!metafile.inputs[`src/spaces/${file}.tsx`], file);
});
