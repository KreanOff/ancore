import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build, transform } from 'esbuild';
import ts from 'typescript';

// Execute TaskPage's real action callbacks with HTTP controlled.
const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import TaskPage from './src/tasks/TaskPage';
      import CommentComposer from './src/tasks/CommentComposer';
      export function capture(props) {
        renderToStaticMarkup(React.createElement(TaskPage, props));
        return { composer: globalThis.taskComposer, retryRefresh: globalThis.taskRetryRefresh, upload: globalThis.taskUpload, changeStatus: globalThis.taskChangeStatus };
      }
      export const renderComposer = props => renderToStaticMarkup(React.createElement(CommentComposer, props));`,
    resolveDir: new URL('..', import.meta.url).pathname,
  },
  plugins: [
    {
      name: 'task-action-boundaries',
      setup(builder) {
        builder.onLoad({ filter: /\/tasks\/TaskPage\.tsx$/ }, async (args) => ({
          contents: (await readFile(args.path, 'utf8')).replace(
            'const errorBanner',
            'globalThis.taskRetryRefresh = retryRefresh; globalThis.taskUpload = uploadAttachments; globalThis.taskChangeStatus = changeStatus; const errorBanner',
          ),
          loader: 'tsx',
        }));
        builder.onResolve({ filter: /^\.\/CommentComposer$/ }, (args) => {
          if (!args.importer.endsWith('/tasks/TaskPage.tsx')) return;
          return { path: args.path, namespace: 'task-action-boundary' };
        });
        builder.onLoad({ filter: /.*/, namespace: 'task-action-boundary' }, () => ({
          contents: `export default function Composer(props) { globalThis.taskComposer = props; return null; }`,
        }));
      },
    },
  ],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
});

// Exercise the actual submit function and its state setters without a browser DOM.
const composerSource = ts.createSourceFile(
  'CommentComposer.tsx',
  await readFile(new URL('../src/tasks/CommentComposer.tsx', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let submit;
function findSubmit(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'submit') submit = node.getText();
  ts.forEachChild(node, findSubmit);
}
findSubmit(composerSource);
assert.ok(submit, 'CommentComposer must expose its submit handler');
const submitBundle = await transform(`${submit}\nexport { submit };`, {
  loader: 'tsx',
  format: 'cjs',
});

function page() {
  return {
    type: 'space-task',
    url: '/space/test/tasks/TS-1/',
    api_url: '/api/v1/page/',
    data: {
      item: {
        id: 1,
        key: 'TS-1',
        title: 'Zadanie',
        status: 'new',
        in_backlog: true,
        transitions: [{ key: 'in_progress', label: 'W toku', category: 'in_progress' }],
      },
      description_html: '',
      tags: [],
      planning_fields: [],
      can_edit: true,
      error: '',
      tab: 'main',
      tabs: [{ key: 'main', label: 'Zadanie', icon: 'list' }],
      back_url: '/space/test/',
      statuses: [{ key: 'new', label: 'Nowe', category: 'new' }],
      status: 'new',
      comments: [],
      children: [],
      files: [],
      history: [],
      mentions: [],
      comment_draft: 'Szkic komentarza',
      attachment_limit: 10,
      attachment_max_size: 1024,
      attachment_accept: '.txt',
      created_by: null,
      work_log: { total_minutes: 0, total_label: '0 min', count: 0, pages: 1, results: [] },
      team: { can_manage: false, is_owner: true, members: [] },
    },
  };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
function harness() {
  const initial = page(),
    posts = [],
    requests = [],
    controls = { failPost: false, failRefresh: false };
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    require: createRequire(import.meta.url),
    AbortController,
    AbortSignal,
    FormData,
    URL,
    TextEncoder,
    TextDecoder,
    Buffer,
    console,
    process,
    setTimeout,
    clearTimeout,
    setImmediate,
    location: new URL('/space/test/tasks/TS-1/?view=list&tab=history', 'http://ancore.test'),
    fetch: async (url, options) => {
      const post = options.method === 'POST';
      requests.push(options.method);
      if (post) {
        posts.push(options.body);
        controls.postTarget = new URL(url, context.location.origin).searchParams.get('url');
        if (controls.postWait) await controls.postWait;
        if (controls.postError) throw controls.postError;
      }
      return {
        ok: post ? !controls.failPost : !controls.failRefresh,
        status: post ? (controls.failPost ? 500 : 200) : controls.failRefresh ? 503 : 200,
        headers: { get: () => 'application/json' },
        json: async () => (post ? {} : initial),
      };
    },
  };
  vm.runInNewContext(bundle.outputFiles[0].text, context);
  const { composer, retryRefresh, upload, changeStatus } = module.exports.capture({
    initial,
    csrfToken: 'token',
  });
  return {
    composer,
    retryRefresh,
    upload,
    changeStatus,
    controls,
    posts,
    requests,
    renderComposer: module.exports.renderComposer,
    initial,
  };
}
function draft(send) {
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    FormData,
    pending: false,
    text: 'Szkic komentarza',
    files: [new File(['Treść pliku'], 'notatka.txt', { type: 'text/plain' })],
    mentions: [{ user_id: 2, start: 0, end: 5 }],
    query: { value: 'osoba' },
    life: { current: true },
    send,
  };
  for (const name of ['Text', 'Files', 'Mentions', 'Query'])
    context['set' + name] = (value) => {
      context[name.toLowerCase()] = value;
    };
  vm.runInNewContext(submitBundle.code, context);
  return { state: context, submit: module.exports.submit };
}

test('a second task action cannot submit while the first POST is pending', async () => {
  const saving = deferred(),
    app = harness();
  app.controls.postWait = saving.promise;
  const first = app.composer.send({ action: 'comment', message: 'Pierwszy' });
  assert.equal(await app.composer.send({ action: 'comment', message: 'Drugi' }), false);
  assert.equal(app.posts.length, 1);
  saving.resolve();
  assert.equal(await first, true);
  assert.equal(app.posts.length, 1);
  assert.equal(app.posts[0].get('message'), 'Pierwszy');
});

test('HTTP failure preserves the comment draft and permits a retry', async () => {
  const app = harness(),
    composer = draft(app.composer.send),
    attachment = composer.state.files[0],
    mentions = composer.state.mentions;
  app.controls.failPost = true;
  await composer.submit();
  assert.equal(app.posts.length, 1);
  assert.equal(composer.state.text, 'Szkic komentarza');
  assert.equal(composer.state.files[0], attachment);
  assert.equal(composer.state.mentions, mentions);
  app.controls.failPost = false;
  await composer.submit();
  assert.equal(app.posts.length, 2);
  assert.equal(app.posts[1].get('message'), 'Szkic komentarza');
  assert.equal(app.posts[1].get('comment_attachments').name, 'notatka.txt');
  assert.equal(composer.state.text, '');
  assert.equal(composer.state.files.length, 0);
  assert.equal(composer.state.mentions.length, 0);
  assert.equal(composer.state.query, null);
});

test('an interrupted request releases the action lock for a retry', async () => {
  const app = harness();
  app.controls.postError = new Error('Zapis niedostępny');
  assert.equal(await app.composer.send({ action: 'comment', message: 'Szkic' }), false);
  assert.equal(app.posts.length, 1);
  app.controls.postError = null;
  assert.equal(await app.composer.send({ action: 'comment', message: 'Szkic' }), true);
  assert.equal(app.posts.length, 2);
});

test('preview upload submits attachments without task properties and retries only a failed read', async () => {
  const app = harness();
  const file = new File(['Treść'], 'notatka.txt', { type: 'text/plain' });
  app.controls.failRefresh = true;
  await app.upload([file]);
  assert.deepEqual(app.requests, ['POST', 'GET']);
  assert.deepEqual([...app.posts[0].keys()], ['action', 'files']);
  assert.equal(app.posts[0].get('action'), 'attachment');
  assert.equal(app.posts[0].get('files').name, file.name);
  app.controls.failRefresh = false;
  await app.retryRefresh();
  assert.deepEqual(app.requests, ['POST', 'GET', 'GET']);
});

test('preview status changes submit only the allowed transition and source snapshot', async () => {
  const app = harness();
  await app.changeStatus('closed');
  assert.equal(app.posts.length, 0);

  const saving = deferred();
  app.controls.postWait = saving.promise;
  const first = app.changeStatus('in_progress');
  await app.changeStatus('in_progress');
  assert.deepEqual(app.requests, ['POST']);
  assert.deepEqual(Object.fromEntries(app.posts[0]), {
    action: 'status',
    status: 'in_progress',
    source_status: 'new',
    source_in_backlog: 'true',
  });
  assert.equal(app.controls.postTarget, '/space/test/tasks/TS-1/?view=list&tab=history');
  saving.resolve();
  await first;
  assert.deepEqual(app.requests, ['POST', 'GET']);
});

test('a committed comment clears its draft when refresh fails and retries only the read', async () => {
  const app = harness(),
    composer = draft(app.composer.send);
  app.controls.failRefresh = true;
  await composer.submit();
  assert.deepEqual(app.requests, ['POST', 'GET']);
  assert.equal(composer.state.text, '');
  assert.equal(composer.state.files.length, 0);
  assert.equal(composer.state.mentions.length, 0);
  await app.retryRefresh();
  assert.deepEqual(app.requests, ['POST', 'GET', 'GET']);
  app.controls.failRefresh = false;
  await app.retryRefresh();
  assert.deepEqual(app.requests, ['POST', 'GET', 'GET', 'GET']);
  assert.equal(app.posts.length, 1);
});

test('a pending task action disables editing and submitting the comment draft', () => {
  const app = harness();
  const html = app.renderComposer({ data: app.initial.data, pending: true, send: () => {} });
  assert.match(html, /class="tasks-mention-highlights" aria-hidden="true"/);
  assert.match(html, /<textarea[^>]*disabled=""[^>]*>Szkic komentarza<\/textarea>/);
  assert.match(html, /<input[^>]*type="file"[^>]*disabled=""/);
  assert.match(html, /<button[^>]*aria-label="Wyślij komentarz"[^>]*disabled=""/);
});

test('draft highlights follow selected Unicode ranges, scrolling and edits', async () => {
  const window = {};
  const document = {
    readyState: 'loading',
    addEventListener() {},
    createElement: (tag) => ({ tag }),
  };
  const adapter = await readFile(
    new URL('../../../static/js/collaboration.js', import.meta.url),
    'utf8',
  );
  vm.runInNewContext(adapter, { window, document });
  const { highlightMentions } = window.AncoreCollaboration;
  const layer = {
    replaceChildren(...parts) {
      this.parts = parts;
    },
    scrollTo(x, y) {
      this.position = [x, y];
    },
  };
  const input = { value: '🙂 @Anna Nowak i @Jan, <tekst> @Jan\n', scrollTop: 22, scrollLeft: 0 };
  const anna = { start: 2, end: 13 };
  const jan = { start: 16, end: 20 };
  highlightMentions(input, layer, [jan, anna]);
  assert.deepEqual(layer.parts, [
    '🙂 ',
    { tag: 'mark', textContent: '@Anna Nowak' },
    ' i ',
    { tag: 'mark', textContent: '@Jan' },
    ', <tekst> @Jan\n',
    '\u200b',
  ]);
  assert.deepEqual(layer.position, [0, 22]);
  input.value = '🙂 @Anna Nowakowa i @Jan';
  highlightMentions(input, layer, [anna]);
  assert.deepEqual(layer.parts, []);
  input.value = '🙂 @Anna Nowak';
  highlightMentions(input, layer, [anna]);
  assert.equal(layer.parts[1].textContent, '@Anna Nowak');
  highlightMentions(input, layer, []);
  assert.deepEqual(layer.parts, []);
});
