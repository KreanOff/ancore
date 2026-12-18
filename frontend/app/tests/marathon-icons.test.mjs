import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';

const asset = (path) => readFileSync(new URL('../../../static/' + path, import.meta.url), 'utf8');
const sprite = '/assets/img/marathon/icons.svg';
const document = {
  body: { dataset: { iconSprite: sprite } },
  readyState: 'loading',
  addEventListener() {},
};
const context = vm.createContext({
  window: {},
  document,
  module: {},
  require: createRequire(import.meta.url),
});
vm.runInContext(asset('js/marathon-icons.js'), context);
vm.runInContext(asset('js/ancore-icons.js'), context);
const { AncoreIcons: icons, AncoreIconCatalog: catalog } = context.window;

test('every public symbol and legacy alias resolves locally', () => {
  const svg = asset('img/marathon/icons.svg');
  const ids = [...svg.matchAll(/<symbol id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual([...catalog].sort(), ids.sort());
  for (const name of Object.values(icons.legacyMap)) assert.ok(catalog.has(name), name);
  assert.equal(icons.safeName('edit'), 'pencil');
  assert.equal(icons.safeName('calendarDays'), 'calendar-days');
  assert.equal(icons.safeName('📎'), 'paperclip');
  assert.equal(icons.safeName('invalid', 'star'), 'star');
  assert.equal(icons.safeName('constructor'), 'circle');
});

test('React displays the local symbol and repeated renders leave its SVG intact', async () => {
  const bundle = await build({
    entryPoints: [new URL('../src/shared/Icon.tsx', import.meta.url).pathname],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    external: ['react/jsx-runtime'],
    write: false,
  });
  vm.runInContext(bundle.outputFiles[0].text, context);
  const { Icon } = context.module.exports;
  for (const name of ['star', 'star-filled', 'trash-2', '✔️', '📅']) {
    const html = renderToStaticMarkup(Icon({ name, className: 'nav-icon' }));
    const symbol = icons.safeName(name);
    assert.ok(html.includes('class="ancore-icon nav-icon"'));
    assert.ok(html.includes('aria-hidden="true"'));
    assert.ok(html.includes(`href="${sprite}#${symbol}"`));
    const attrs = Object.fromEntries(
      [...html.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
    );
    const svg = { localName: 'svg', getAttribute: (key) => attrs[key] };
    icons.render({ querySelectorAll: () => [svg] });
  }
});
