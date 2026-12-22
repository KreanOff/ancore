import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

// Render TaskPage and its real Members children from the page API contract.
const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import TaskPage from './src/tasks/TaskPage';
      import { PendingAttachment } from './src/tasks/Activity';
      export const renderPending = props => renderToStaticMarkup(React.createElement(PendingAttachment, props));
      export const render = props => renderToStaticMarkup(React.createElement(TaskPage, props));`,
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
  AbortController,
  location: { search: '' },
  document: {
    body: { dataset: { documentIcons: '/static/img/documents/marathon.svg' } },
    getElementById: () => null,
  },
  TextEncoder,
  TextDecoder,
  Buffer,
  console,
  process,
  setTimeout,
  clearTimeout,
  setImmediate,
});

function field(name, type = 'text') {
  return {
    name,
    id: `task-${name}`,
    label: name,
    type,
    value: name === 'title' ? 'Zadanie testowe' : '',
    errors: [],
    attrs: {},
  };
}

function page(viewer) {
  const manager = ['owner', 'admin'].includes(viewer);
  const members = ['owner', 'admin', 'member', 'observer'].map((role, index) => ({
    id: index + 1,
    user_id: index + 1,
    name: role,
    email: `${role}@example.test`,
    avatar: {},
    role,
    role_label: role,
    created_at: null,
    can_change: manager && role !== 'owner' && (viewer === 'owner' || role !== 'admin'),
  }));
  const schema = { fields: [], errors: [] };
  return {
    initial: {
      type: 'space-task',
      url: '/space/test/tasks/TS-1/?tab=members',
      api_url: '/api/v1/page/',
      data: {
        item: {
          id: 1,
          key: 'TS-1',
          title: 'Zadanie testowe',
          status_label: 'Do zrobienia',
          category: 'new',
          transitions: [{ key: 'in_progress', label: 'W toku', category: 'in_progress' }],
          priority: 'medium',
          priority_label: 'Średni',
          type_label: 'Zadanie',
          type_icon: 'square-check',
          task_type_label: 'Ogólne',
        },
        description_html: '<p>Opis <strong>zadania</strong></p>',
        tags: ['Zgłoszenie'],
        planning_fields: [{ name: 'custom_client', label: 'Klient', value: 'Firma' }],
        can_edit: viewer !== 'observer',
        error: '',
        tab: 'members',
        tabs: [{ key: 'members', label: 'Członkowie', icon: 'users' }],
        back_url: '/space/test/',
        edit_page_url: '/space/test/tasks/TS-1/edit/page/',
        visibility: 'private',
        statuses: [{ key: 'new', label: 'Nowe', category: 'new' }],
        status: 'new',
        comments: [],
        children: [],
        files: [],
        history: [],
        mentions: [],
        comment_draft: '',
        created_by: null,
        work_log: { total_minutes: 0, total_label: '0 min', count: 0, pages: 1, results: [] },
        team_url: '/space/test/tasks/TS-1/team/',
        team: {
          can_manage: manager,
          is_owner: viewer === 'owner',
          share_form: { ...schema, fields: [field('email'), field('role', 'select')] },
          members,
        },
      },
    },
    csrfToken: 'token',
  };
}

test('task properties render as text and authorized users can open the separate editor', () => {
  const props = page('owner');
  props.initial.data.tab = 'main';
  const html = module.exports.render(props);
  assert.match(html, /<h1 class="tasks-topbar-title work-space-title">Zadanie testowe<\/h1>/);
  assert.match(html, /<h2 class="work-task-heading">.*?Opis<\/h2>/);
  assert.match(html, /<p>Opis <strong>zadania<\/strong><\/p>/);
  for (const text of ['Klient', 'Firma', 'Średni', 'Ogólne', 'Zgłoszenie', 'Brak terminu'])
    assert.ok(html.includes(text));
  assert.match(html, /href="\/space\/test\/tasks\/TS-1\/edit\/page\/"/);
  assert.match(html, /<button[^>]+aria-label="Przejdź do: W toku"/);
  assert.doesNotMatch(
    html,
    /contenteditable|<select|name="(?:title|description|priority|due_at)"/i,
  );
  assert.doesNotMatch(module.exports.render(page('observer')), /\/edit\/page\/|Przejdź do: W toku/);
});

test('both subtask links offer a preview to editors and observers', () => {
  for (const role of ['owner', 'observer']) {
    const props = page(role);
    const data = props.initial.data;
    const url = '/space/test/tasks/TS-1-2/';
    data.tab = 'subtasks';
    data.children = [
      {
        ...data.item,
        key: 'TS-1-2',
        id: 2,
        task_id: 2,
        status: 'new',
        title: 'Pierwszy etap',
        url,
        edit_url: url + 'edit/',
        editable: data.can_edit,
      },
    ];
    const html = module.exports.render(props);
    const links = html.match(/<a class="(?:work-item-key|tasks-row-title)"[^>]*>/g);
    assert.equal(links.length, 2);
    for (const link of links) {
      assert.ok(link.includes(`href="${url}"`));
      assert.match(link, /aria-haspopup="dialog"/);
      assert.match(link, /title="Podgląd podzadania TS-1-2"/);
    }
  }
});

test('task chat highlights selected names and leaves other text and plain comments intact', () => {
  const props = page('observer');
  const data = props.initial.data;
  data.tab = 'main';
  const comment = {
    actor: 'Anna',
    kind: 'comment',
    avatar: {},
    created_at: '2026-12-16T10:00:00Z',
    files: [],
  };
  data.comments = [
    {
      ...comment,
      id: 1,
      message: '🙂 @Żaneta Nowak, sprawdź <plik>\n@owner',
      comment_parts: [
        { text: '🙂 ', mention: false },
        { text: '@Żaneta Nowak', mention: true },
        { text: ', sprawdź <plik>\n', mention: false },
        { text: '@owner', mention: true },
      ],
    },
    { ...comment, id: 2, message: '@Żaneta Nowak i anna@example.test' },
  ];
  const html = module.exports.render(props);
  assert.ok(
    html.includes('🙂 <mark>@Żaneta Nowak</mark>, sprawdź &lt;plik&gt;\n<mark>@owner</mark>'),
  );
  assert.ok(html.includes('@Żaneta Nowak i anna@example.test'));
});

test('a read-only task and its chat use the same cards for images and documents', () => {
  const props = page('observer');
  const data = props.initial.data;
  data.tab = 'main';
  const files = '/space/test/tasks/TS-1/files/';
  data.files = [
    {
      id: 1,
      image: true,
      name: 'photo.png',
      size: '275.6 KB',
      url: files + '1/',
      preview_url: files + '1/preview/',
      type_class: 'image',
      variant: 'image',
    },
    {
      id: 2,
      image: false,
      name: 'brief.pdf',
      size: '5.5 MB',
      url: files + '2/',
      preview_url: files + '2/preview/',
      type_class: 'pdf',
      variant: 'pdf',
    },
  ];
  data.comments = [
    {
      id: 1,
      actor: 'Anna',
      kind: 'comment',
      message: 'Załączniki',
      avatar: {},
      created_at: '2026-12-16T10:00:00Z',
      files: data.files,
    },
  ];
  const html = module.exports.render(props);
  const grids = html.match(/<div class="tasks-attachments-grid">.*?(?=<\/section>)/g);
  assert.equal(grids?.length, 2);
  assert.equal(grids[1], grids[0]);
  assert.equal(html.split(`<img src="${files}1/" alt="" loading="lazy"`).length - 1, 2);
  for (const [stem, extension] of [
    ['photo', '.png'],
    ['brief', '.pdf'],
  ]) {
    const caption = `<span class="app-file-name__stem">${stem}</span><span class="app-file-name__extension">${extension}</span>`;
    assert.equal(html.split(caption).length - 1, 2);
  }
  assert.equal(html.match(/marathon\.svg#image"/g)?.length, 2);
  assert.equal(html.match(/marathon\.svg#pdf"/g)?.length, 2);
  assert.ok(!html.includes(`<img src="${files}2/"`));
  for (const file of data.files) {
    assert.ok(grids[1].includes(`class="tasks-attachment-size">${file.size}</span>`));
    assert.ok(grids[1].includes(`href="${file.preview_url}"`));
    assert.ok(grids[1].includes(`href="${file.url}" download="${file.name}"`));
  }
  assert.doesNotMatch(html, /Dodaj załącznik|Usuń załącznik/);
});

test('pending task and comment files use the final extension and a generic fallback', () => {
  const variants = { '.xlsx': 'excel', '.pptx': 'powerpoint', '.csv': 'excel', '.png': 'image' };
  for (const [name, variant] of [
    ['Plan.2.XLSX', 'excel'],
    ['Pokaz.pptx', 'powerpoint'],
    ['Zestawienie.CSV', 'excel'],
    ['Zdjęcie.PNG', 'image'],
    ['bez rozszerzenia', 'generic'],
    ['nieznany.xyz', 'generic'],
  ]) {
    const html = module.exports.renderPending({ file: { name, size: 1024 }, variants });
    assert.ok(html.includes('class="tasks-attachment-card tasks-attachment-card--pending"'));
    assert.ok(html.includes('class="tasks-attachment-size">1.0 KB</span>'));
    assert.equal(html.includes('<img '), variant === 'image');
    assert.ok(html.includes(`/static/img/documents/marathon.svg#${variant}"`));
    assert.ok(html.includes('aria-hidden="true"'));
    assert.ok(html.includes(name));
  }
});

test('attachment labels preserve the original name while keeping the final extension separate', () => {
  for (const [stem, extension] of [
    ['Bardzo długa nazwa dokumentu do załączenia.2', '.XLSX'],
    ['zbiór.tar', '.gz'],
    ['.ukryty', ''],
    ['bez kropki', ''],
    ['ostatnia kropka.', ''],
  ]) {
    const name = stem + extension;
    const html = module.exports.renderPending({ file: { name, size: 1024 }, variants: {} });
    assert.ok(html.includes(`title="${name}"`));
    assert.ok(html.includes(`<span class="app-file-name__stem">${stem}</span>`));
    if (extension)
      assert.ok(html.includes(`<span class="app-file-name__extension">${extension}</span>`));
    else assert.doesNotMatch(html, /app-file-name__extension/);
    assert.equal(
      html.split('<span class="tasks-attachment-size">')[0].replace(/<[^>]+>/g, ''),
      name,
    );
  }
});

for (const viewer of ['owner', 'admin', 'member', 'observer']) {
  test(`${viewer} sees the member directory and sharing only with management permission`, () => {
    const html = module.exports.render(page(viewer));
    for (const role of ['owner', 'admin', 'member', 'observer']) {
      assert.ok(html.includes(`${role}@example.test`));
      const checkbox = html.match(
        new RegExp(`<input[^>]+aria-label="Zaznacz członka ${role}"[^>]*>`),
      );
      assert.ok(checkbox);
      const canChange =
        ['owner', 'admin'].includes(viewer) &&
        role !== 'owner' &&
        (viewer === 'owner' || role !== 'admin');
      assert.equal(checkbox[0].includes('disabled'), !canChange);
    }
    assert.equal(html.includes('>Udostępnij</span>'), ['owner', 'admin'].includes(viewer));
  });
}

test('a public task renders inherited access without sharing or row selection', () => {
  const props = page('owner');
  props.initial.data.visibility = 'public';
  const html = module.exports.render(props);
  assert.match(
    html,
    /class="app-toolbar__context" role="status">Zadanie publiczne dziedziczy dostęp/,
  );
  assert.doesNotMatch(html, />Udostępnij<\/span>/);
  assert.match(html, /<input[^>]+aria-label="Zaznacz wszystkich członków"[^>]+disabled/);
  assert.match(html, /<input[^>]+aria-label="Zaznacz członka member"[^>]+disabled/);
});
