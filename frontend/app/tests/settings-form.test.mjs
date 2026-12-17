import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const bundle = await build({
  stdin: {
    contents: `
      export { SettingsBanner, bannerFileError } from './forms/SettingsBanner';
      export { SettingsLayout } from './forms/SettingsLayout';
      export { SettingsActions, SettingsTitle } from './shared/SettingsForm';
    `,
    resolveDir: new URL('../src/', import.meta.url).pathname,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const module = { exports: {} };
vm.runInNewContext(bundle.outputFiles[0].text, {
  module,
  exports: module.exports,
  require: createRequire(import.meta.url),
});
const { SettingsLayout, SettingsActions, SettingsTitle, SettingsBanner, bannerFileError } =
  module.exports;

function render(names, sectionTitle, visual, banner) {
  return renderToStaticMarkup(
    createElement(SettingsLayout, {
      fields: names.map((name) => ({ name, hidden: ['query', 'revision'].includes(name) })),
      renderField: (field) => createElement('input', { name: field.name }),
      sectionTitle,
      visual,
      banner,
    }),
  );
}

test('settings preserve both space keys and put the configuration after the description', () => {
  const html = render(
    ['name', 'kind', 'description', 'drive_key', 'key', 'visibility', 'template'],
    'Konfiguracja przestrzeni',
    'Awatar',
  );
  assert.match(html, /Dane podstawowe.*Awatar.*name="name".*visibility.*name="key".*drive_key/);
  assert.match(html, /name="description".*Konfiguracja przestrzeni.*name="kind".*name="template"/);
  assert.equal((html.match(/<input/g) || []).length, 7);
});

test('the filter editor gets the hidden query exactly once and preserves the revision', () => {
  const html = render(['query', 'revision', 'name', 'description'], 'Warunki wyszukiwania');
  assert.match(html, /revision.*Dane podstawowe.*description.*Warunki wyszukiwania.*name="query"/);
  assert.equal((html.match(/<input/g) || []).length, 4);
  assert.doesNotMatch(html, /app-settings-visual/);
});

test('scope controls follow the dashboard preferences and optional sections collapse', () => {
  const html = render(
    ['scope_spaces', 'name', 'scope_filter', 'data_scope', 'refresh_interval', 'other'],
    'Dane i odświeżanie',
  );
  assert.match(
    html,
    /Dane i odświeżanie.*data_scope.*refresh_interval.*scope_spaces.*scope_filter.*other/,
  );
  assert.doesNotMatch(render(['name', 'key'], 'Opcje'), /Opcje/);
});

test('the title keeps the context and the whole object name as separate text', () => {
  const html = renderToStaticMarkup(
    createElement(SettingsTitle, {
      context: 'Ustawienia dysku',
      name: 'Grafiki · 2026',
    }),
  );
  assert.match(
    html,
    /<h1.*Ustawienia dysku<\/span>.*title="Grafiki · 2026">Grafiki · 2026<\/span><\/h1>/,
  );
});

test('only editable forms have a submit action, enabled for unsaved changes', () => {
  const cancel = () => {};
  const buttons = (props) =>
    SettingsActions({ ...props, onCancel: cancel }).props.actions.props.children;
  const [back, readOnlySave] = buttons({ readOnly: true, dirty: true });
  assert.equal(back.props.children, 'Wróć');
  assert.equal(back.props.onClick, cancel);
  assert.equal(readOnlySave, false);
  const [close, save] = buttons({ dirty: true });
  assert.equal(close.props.children, 'Anuluj');
  assert.equal(close.props.type, 'button');
  assert.equal(save.props.type, 'submit');
  assert.equal(save.props.disabled, false);
  assert.equal(buttons({})[1].props.disabled, true);
  assert.ok(buttons({ dirty: true, pending: true }).every((button) => button.props.disabled));
});

test('banner preview uses the pending change, shows errors and stays in the settings form', () => {
  const banner = {
    selected: '',
    default: 'station',
    url: '/station.webp',
    presets: [{ key: 'station', label: 'Stacja', url: '/station.webp' }],
  };
  const names = ['name', 'description', 'refresh_interval'];
  const settings = (draft, errors = []) =>
    render(
      names,
      'Dane i odświeżanie',
      'Awatar',
      createElement(SettingsBanner, { banner, draft, errors }),
    );
  assert.match(
    settings(),
    />Baner<.*src="\/station.webp" alt="Stacja".*Zmień baner.*Dane podstawowe.*description.*Dane i odświeżanie/,
  );
  const html = settings({ choice: 'custom', url: 'blob:preview' }, ['Nieprawidłowy plik']);
  assert.match(html, /src="blob:preview" alt="Własny obraz"/);
  assert.match(html, /aria-invalid="true".*role="alert".*Nieprawidłowy plik/);
  assert.doesNotMatch(html, /\/station.webp/);
  assert.doesNotMatch(render(['name', 'description']), /Zmień baner/);
});

test('banner files require a supported extension, type and nonempty content within the limit', () => {
  const max = 5 * 1024 * 1024;
  const validate = (name, type, size = max) => bannerFileError({ name, type, size }, max);
  for (const [name, type] of [
    ['1.PNG', 'image/png'],
    ['2.jpg', 'image/jpeg'],
    ['3.jpeg', 'image/jpeg'],
    ['4.webp', 'image/webp'],
  ])
    assert.equal(validate(name, type), '');
  assert.match(validate('image.png', 'image/png', 0), /pusty/);
  assert.match(validate('image.png', 'image/png', max + 1), /5 MB/);
  assert.match(validate('image.svg', 'image/png'), /PNG, JPG lub WebP/);
  assert.match(validate('image.png', 'text/html'), /PNG, JPG lub WebP/);
});
