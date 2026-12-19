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
      export { SettingsBanner, bannerDraft, sameBannerDraft, writeBannerDraft } from './forms/SettingsBanner';
      export { default as WorkspaceSettings } from './workspaces/SettingsPage';
      export { BannerPicker } from './shared/BannerPicker';
      export { BannerCropDialog } from './shared/BannerCropDialog';
      export { bannerFileError } from './shared/banner-upload';
      export { SettingsLayout } from './forms/SettingsLayout';
      export { SettingsActions, SettingsTitle } from './shared/SettingsForm';
    `,
    resolveDir: new URL('../src/', import.meta.url).pathname,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', './Modal'],
  write: false,
});
const module = { exports: {} };
vm.runInNewContext(bundle.outputFiles[0].text, {
  module,
  AbortController,
  exports: module.exports,
  require: (name) =>
    name === './Modal'
      ? {
          Modal: ({ className, children, header, footer }) =>
            createElement(
              'section',
              { className },
              header?.(() => {}),
              children,
              footer,
            ),
        }
      : createRequire(import.meta.url)(name),
});
const {
  SettingsLayout,
  SettingsActions,
  SettingsTitle,
  SettingsBanner,
  WorkspaceSettings,
  bannerDraft,
  sameBannerDraft,
  writeBannerDraft,
  BannerPicker,
  BannerCropDialog,
  bannerFileError,
} = module.exports;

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
    crop: { x: 30, y: 58, zoom: 1.5 },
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
  assert.match(
    settings(),
    /object-position:30% 58%;transform:scale\(1.5\);transform-origin:30% 58%/,
  );
  const html = settings(
    { choice: 'custom', url: 'blob:preview', crop: { x: 0, y: 100, zoom: 2 } },
    ['Nieprawidłowy plik'],
  );
  assert.match(html, /src="blob:preview" alt="Własny obraz"/);
  assert.match(html, /object-position:0% 100%;transform:scale\(2\);transform-origin:0% 100%/);
  assert.match(html, /aria-invalid="true".*role="alert".*Nieprawidłowy plik/);
  assert.doesNotMatch(html, /\/station.webp/);
  assert.doesNotMatch(render(['name', 'description']), /Zmień baner/);
});

test('a member sees the selected Workspace banner above its identity without editing controls', () => {
  const html = renderToStaticMarkup(
    createElement(WorkspaceSettings, {
      initialTab: 'main',
      team: {
        name: 'Studio',
        code: 'studio',
        description: '',
        form: null,
        can_manage: false,
        banner_url: '/workplaces/3/banner/',
        banner_crop: { x: 68, y: 33, zoom: 2.5 },
      },
    }),
  );
  assert.match(
    html,
    /Baner<.*src="\/workplaces\/3\/banner\/".*object-position:68% 33%;transform:scale\(2.5\).*Dane podstawowe/,
  );
  assert.doesNotMatch(html, /Zmień baner|type="submit"|type="file"/);
});

test('For you and settings detect a new crop or upload but ignore reselecting the default', () => {
  const initial = bannerDraft({
    selected: '',
    url: '/station.webp',
    crop: { x: 30, y: 58, zoom: 1.5 },
  });
  const same = (draft) => sameBannerDraft(draft, initial, 'station');
  assert.ok(same({ ...initial, choice: 'station' }));
  assert.ok(!same({ ...initial, choice: 'orbit' }));
  assert.ok(!same({ ...initial, crop: { ...initial.crop, x: 31 } }));
  const custom = { ...initial, choice: 'custom' };
  const upload = { ...custom, file: new File(['image'], 'baner.webp') };
  assert.ok(!sameBannerDraft(custom, upload, 'station'));
  assert.ok(sameBannerDraft(upload, { ...upload, url: 'blob:preview' }, 'station'));
});

test('workspace, space and dashboard settings send only the committed banner fields', () => {
  const form = new FormData();
  form.set('name', 'Studio');
  writeBannerDraft(form, undefined, 'initial');
  assert.deepEqual([...form.keys()], ['name']);
  const crop = { x: 0, y: 70.5, zoom: 4 };
  writeBannerDraft(form, { choice: 'custom', crop, url: '/workplaces/3/banner/' }, 'initial');
  assert.deepEqual(Object.fromEntries(form), {
    name: 'Studio',
    banner_version: 'initial',
    banner_choice: 'custom',
    banner_x: '0',
    banner_y: '70.5',
    banner_zoom: '4',
  });
  const file = new File(['image'], 'baner.webp', { type: 'image/webp' });
  writeBannerDraft(form, { choice: 'custom', crop, file, url: 'blob:preview' });
  assert.equal(form.get('banner_file'), file);
  const reset = new FormData();
  writeBannerDraft(reset, { choice: '', url: '/station.webp', crop: { x: 50, y: 50, zoom: 1 } });
  assert.equal(reset.get('banner_choice'), '');
  assert.equal(reset.get('banner_zoom'), '1');
});

test('default and selected banners offer cropping from the preview above the gallery', () => {
  const presets = [
    { key: 'station', label: 'Stacja', url: '/station.webp' },
    { key: 'tide', label: 'Przypływ', url: '/tide.webp' },
  ];
  for (const choice of ['', 'tide']) {
    const crop = { x: 10, y: 75.5, zoom: 2.25 };
    const html = renderToStaticMarkup(
      createElement(BannerPicker, {
        presets,
        value: { choice, url: choice ? '/tide.webp' : '/station.webp', crop },
        defaultBanner: presets[0],
        maxSize: 5 * 1024 * 1024,
      }),
    );
    const preview = html.indexOf('Kadruj baner');
    const file = html.indexOf('type="file"');
    assert.ok(file > 0 && file < preview && preview < html.indexOf('Gotowe banery (2)'));
    assert.match(
      html,
      /object-position:10% 75.5%;transform:scale\(2.25\);transform-origin:10% 75.5%/,
    );
    assert.doesNotMatch(html, /type="range"/);
    assert.match(
      html,
      new RegExp(`aria-pressed="${!choice}".*Stacja.*aria-pressed="${!!choice}".*Przypływ`),
    );
    assert.doesNotMatch(html, /class="[^"]*banner-picker-reset"[^>]*disabled/);
    assert.match(html, /Przywróć domyślny.*Anuluj.*Zapisz/);
    assert.doesNotMatch(html, /type="submit"/);
  }
});

test('header and profile banners use matching formats in the picker and its separate crop dialog', () => {
  const value = { choice: 'tide', url: '/tide.webp', crop: { x: 50, y: 50, zoom: 1 } };
  for (const compact of [true, false]) {
    const picker = renderToStaticMarkup(
      createElement(BannerPicker, { compact, value, presets: [], maxSize: 5242880 }),
    );
    const editor = renderToStaticMarkup(
      createElement(BannerCropDialog, { compact, initial: value, maxSize: 5242880 }),
    );
    assert.ok(picker.includes(compact ? '1600 × 220 px' : '1600 × 400 px'));
    assert.equal(picker.includes('banner--compact'), compact);
    assert.equal(editor.includes('banner--compact'), compact);
  }
});

test('banner crop dialog has the photo editor frame, zoom and actions without the picker gallery', () => {
  const html = renderToStaticMarkup(
    createElement(BannerCropDialog, {
      title: 'Edytuj baner przestrzeni',
      compact: true,
      initial: { choice: 'tide', url: '/tide.webp', crop: { x: 10, y: 80, zoom: 3.25 } },
      maxSize: 5 * 1024 * 1024,
    }),
  );
  assert.match(html, /Edytuj baner przestrzeni.*contacts-photo-editor-stage.*Kadr banera/);
  assert.match(html, /object-position:10% 80%;transform:scale\(3.25\);transform-origin:10% 80%/);
  assert.match(
    html,
    /Pomniejsz obraz.*type="range".*min="1" max="4" step="0.01".*325%.*Powiększ obraz/,
  );
  assert.match(html, /contacts-photo-editor-footer.*Usuń.*Zmień.*Zapisz/);
  assert.doesNotMatch(html, /type="submit"|Gotowe banery/);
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
