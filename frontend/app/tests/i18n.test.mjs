import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

async function bundle(entry) {
  const result = await build({
    entryPoints: [new URL(entry, import.meta.url).pathname],
    format: 'cjs',
    bundle: true,
    write: false,
  });
  return result.outputFiles[0].text;
}

const library = await bundle('../src/shared/i18n.ts');
const english = await bundle('../src/english.ts');
function load(lang) {
  const context = vm.createContext({ window: {}, document: { documentElement: { lang } } });
  if (lang === 'en') vm.runInContext(english, context);
  context.module = { exports: {} };
  vm.runInContext(library, context);
  return { ...context.module.exports, messages: context.window.AncoreMessages };
}

test('the English entry includes every server catalogue', async () => {
  const { messages } = load('en');
  const directory = new URL('../../../backend/core/translations/', import.meta.url);
  const expected = {};
  for (const file of await readdir(directory)) {
    if (file.endsWith('.json'))
      Object.assign(expected, JSON.parse(await readFile(new URL(file, directory), 'utf8')));
  }
  assert.deepEqual({ ...messages }, expected);
});

test('Polish works without a catalogue and interpolation preserves names in both languages', () => {
  const pl = load('pl');
  const en = load('en');
  assert.equal(pl.messages, undefined);
  assert.equal(pl.locale, 'pl-PL');
  assert.equal(en.locale, 'en-GB');
  assert.equal(pl.t('Zapisz'), 'Zapisz');
  assert.equal(en.t('Zapisz'), 'Save');
  const name = 'Zapisz {name} $&';
  const label = 'Profil użytkownika: {name}';
  assert.equal(pl.t(label, { name }), 'Profil użytkownika: ' + name);
  assert.equal(en.t(label, { name }), 'User profile: ' + name);
  assert.equal(en.t('constructor'), 'constructor');
});
