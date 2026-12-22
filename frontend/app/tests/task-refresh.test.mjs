import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { transform } from 'esbuild';
import ts from 'typescript';
import { t } from '../src/shared/i18n.ts';

// Run the source callbacks with their component state and HTTP boundaries controlled.
async function callbacks(file, names) {
  const source = ts.createSourceFile(
    file,
    await readFile(new URL('../src/' + file, import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = new Map();
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
      found.set(node.name.text, node.getText().replace(/^export /, ''));
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(found.size, names.length, 'all requested source callbacks must exist');
  return (
    await transform([...found.values()].join('\n') + `\nexport { ${names.join(', ')} };`, {
      loader: 'tsx',
      format: 'cjs',
    })
  ).code;
}
const schemaCallbacks = await callbacks('tasks/SchemaDialog.tsx', ['save']);
const previewCallbacks = await callbacks('tasks/SubtaskPreview.tsx', ['changeStatus']);
const workflowCallbacks = await callbacks('tasks/TaskWorkflow.tsx', ['statusChange']);
const noteCallbacks = await callbacks('tags/NotesDialog.tsx', [
  'refresh',
  'actionError',
  'retryRefresh',
  'act',
]);
const childCallbacks = await callbacks('tasks/TaskPage.tsx', [
  'refresh',
  'refreshError',
  'retryRefresh',
  'editChild',
  'childSaved',
]);
function execute(code, context) {
  const module = { exports: {} };
  vm.runInNewContext(code, {
    t,
    module,
    exports: module.exports,
    FormData,
    PageError: class PageError extends Error {},
    errorMessage: (error) => error.message,
    ...context,
  });
  return module.exports;
}
function setters(context, names) {
  for (const name of names)
    context['set' + name] = (value) => {
      context[name[0].toLowerCase() + name.slice(1)] = value;
    };
}
function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

test('the preview saves only an allowed child transition once and reloads both views', async () => {
  const pending = deferred();
  const requests = [];
  const item = {
    editable: true,
    action_url: '/space/test/tasks/TS-1-2/action/',
    status: 'new',
    in_backlog: true,
    transitions: [{ key: 'in_progress' }],
  };
  const context = {
    ...execute(workflowCallbacks, {}),
    AbortController,
    api: '/api/v1/page/',
    csrfToken: 'token',
    data: { can_edit: false, item },
    loading: false,
    error: '',
    saving: { current: null },
    pageRequest: (api, url, token, signal, body) => {
      requests.push({ url, ...body });
      return pending.promise;
    },
    load: async () => requests.push('preview'),
    onSaved: async () => requests.push('parent'),
  };
  setters(context, ['PendingStatus', 'ActionError']);
  const { changeStatus } = execute(previewCallbacks, context);
  await changeStatus('in_progress');
  context.data.can_edit = true;
  await changeStatus('closed');
  assert.deepEqual(requests, []);
  const first = changeStatus('in_progress');
  await changeStatus('in_progress');
  assert.equal(context.pendingStatus, 'in_progress');
  assert.deepEqual(requests, [
    {
      url: item.action_url,
      action: 'status',
      status: 'in_progress',
      source_status: 'new',
      source_in_backlog: 'true',
    },
  ]);
  pending.resolve({ saved: true });
  await first;
  assert.equal(context.pendingStatus, '');
  assert.equal(context.actionError, '');
  assert.deepEqual(requests.slice(1).sort(), ['parent', 'preview']);
});

function childHarness() {
  class HTMLElement {}
  const trigger = new HTMLElement();
  const requests = [],
    navigations = [],
    context = {
      initial: { api_url: '/api/v1/page/', url: '/space/test/tasks/TS-1/?tab=subtasks' },
      csrfToken: 'token',
      taskUrl: { current: '/space/test/tasks/TS-1/?tab=subtasks' },
      life: { current: new AbortController() },
      actionPending: { current: false },
      dialogReturnFocus: { current: null },
      document: { activeElement: trigger, body: new HTMLElement() },
      childEditor: null,
      failRead: false,
      replyType: 'form',
      pageRequest: async (api, url, token, signal, body) => {
        requests.push({ api, url, token, signal, body });
        if (context.readWait) await context.readWait;
        if (context.failRead) throw new Error('GET 503');
        return url === context.initial.url
          ? { type: 'space-task', data: { children: [{ title: 'Zmienione podzadanie' }] } }
          : {
              type: context.replyType,
              data: {
                action: url,
                return_url: context.initial.url,
                title: 'Edytuj zadanie',
                form: { fields: [{ name: 'title', value: 'Podzadanie' }] },
              },
            };
      },
      navigate: (url) => navigations.push(url),
    };
  setters(context, ['Busy', 'Error', 'RefreshFailed', 'Data', 'ChildEditor']);
  context.setBusy = (value) => {
    context.busy = value;
    if (value) context.document.activeElement = context.document.body;
  };
  const item = {
    key: 'TS-2',
    title: 'Podzadanie',
    editable: true,
    edit_url: '/space/test/items/2/edit/',
  };
  return { context, requests, navigations, item, trigger, ...execute(childCallbacks, context) };
}

test('opening a subtask blocks a second editor request until the first resolves', async () => {
  const app = childHarness(),
    loading = deferred();
  app.context.readWait = loading.promise;
  app.context.document.activeElement = app.context.document.body;
  const first = app.editChild(app.item, app.trigger);
  await app.editChild(
    { ...app.item, key: 'TS-3', edit_url: '/space/test/items/3/edit/' },
    app.context.document.body,
  );
  assert.equal(app.requests.length, 1);
  assert.equal(app.context.busy, true);
  assert.equal(app.context.document.activeElement, app.context.document.body);
  assert.equal(app.context.dialogReturnFocus.current, app.trigger);
  loading.resolve();
  await first;
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].url, app.item.edit_url);
  assert.equal(app.requests[0].api, app.context.initial.api_url);
  assert.equal(app.requests[0].token, 'token');
  assert.equal(app.requests[0].signal, app.context.life.current.signal);
  assert.equal(app.requests[0].body, undefined);
  assert.equal(app.context.childEditor.action, app.item.edit_url);
  assert.equal(app.context.childEditor.title, 'Edytuj podzadanie TS-2');
  assert.equal(app.context.childEditor.form.fields[0].value, 'Podzadanie');
  assert.equal(app.context.busy, false);
  assert.equal(
    app.context.dialogReturnFocus.current,
    app.trigger,
    'loading and rejected overlapping opens retain the original return target',
  );
  assert.deepEqual(app.navigations, []);
});

test('a read-only subtask does not request an editor', async () => {
  const app = childHarness();
  await app.editChild({ ...app.item, editable: false }, app.trigger);
  assert.equal(app.requests.length, 0);
  assert.equal(app.context.childEditor, null);
});

test('a failed or invalid subtask response shows an error and permits reopening', async () => {
  const app = childHarness();
  app.context.failRead = true;
  await app.editChild(app.item, app.trigger);
  assert.equal(app.context.childEditor, null);
  assert.equal(app.context.error, 'GET 503');
  assert.equal(app.context.busy, false);
  app.context.failRead = false;
  app.context.replyType = 'space-task';
  await app.editChild(app.item, app.trigger);
  assert.equal(app.context.childEditor, null);
  assert.equal(app.context.error, 'Nie udało się otworzyć edycji podzadania.');
  app.context.replyType = 'form';
  await app.editChild(app.item, app.trigger);
  assert.equal(app.context.childEditor.action, app.item.edit_url);
  assert.equal(app.context.error, '');
  assert.deepEqual(app.navigations, []);
});

test('a saved subtask closes its editor and refreshes the parent without navigation', async () => {
  const app = childHarness();
  await app.editChild(app.item, app.trigger);
  app.context.failRead = true;
  await app.childSaved('/space/test/tasks/TS-2/');
  assert.equal(app.context.childEditor, null);
  assert.equal(app.context.refreshFailed, true);
  assert.match(app.context.error, /^Zapisano zmiany.*GET 503$/);
  assert.equal(app.requests[1].url, app.context.initial.url);
  await app.retryRefresh();
  app.context.failRead = false;
  await app.retryRefresh();
  assert.deepEqual(
    app.requests.slice(1).map((request) => request.url),
    [app.context.initial.url, app.context.initial.url, app.context.initial.url],
  );
  assert.ok(app.requests.every((request) => request.body === undefined));
  assert.equal(app.context.refreshFailed, false);
  assert.equal(app.context.error, '');
  assert.equal(app.context.data.children[0].title, 'Zmienione podzadanie');
  assert.equal(app.context.busy, false);
  assert.deepEqual(app.navigations, []);
});

function schemaHarness(kind) {
  const requests = [],
    context = {
      dialog: { kind, action: kind === 'subtask' ? 'add_subtask' : 'add_work_log', url: '/task/' },
      api: '/api/',
      csrfToken: 'token',
      form: { current: null },
      life: { current: new AbortController() },
      sending: { current: false },
      committed: { current: false },
      dirty: true,
      saved: false,
      closed: 0,
      failPost: false,
      failRefresh: true,
      pageRequest: async (_api, _url, _token, _signal, body) => {
        requests.push(body);
        if (context.postWait) await context.postWait;
        if (context.failPost) throw new Error('POST 503');
      },
      onSaved: async () => {
        requests.push('GET');
        if (context.failRefresh) throw new Error('GET 503');
      },
      onClose: () => context.closed++,
      // Form data is read only for a mutation, never for a refresh retry.
      FormData: class extends FormData {
        constructor() {
          super();
          this.set('title', 'Szkic');
        }
      },
    };
  setters(context, ['Pending', 'Error', 'Saved', 'Dirty', 'Schema']);
  return { context, requests, ...execute(schemaCallbacks, context) };
}

for (const kind of ['subtask', 'log']) {
  test(`${kind} dialog retries only refresh after its mutation committed`, async () => {
    const app = schemaHarness(kind),
      event = { preventDefault() {} };
    await app.save(event);
    assert.equal(app.requests.length, 2);
    assert.equal(app.requests[0].get('action'), app.context.dialog.action);
    assert.equal(app.context.saved, true);
    assert.equal(app.context.dirty, false);
    assert.match(app.context.error, /^Zapisano zmiany.*GET 503$/);
    await app.save(event);
    assert.deepEqual(app.requests.slice(1), ['GET', 'GET']);
    assert.equal(app.context.closed, 0);
    app.context.failRefresh = false;
    await app.save(event);
    assert.deepEqual(app.requests.slice(1), ['GET', 'GET', 'GET']);
    assert.equal(app.context.closed, 1);
  });
}

test('dialog failed POST preserves its draft and concurrent submits cannot repeat it', async () => {
  const app = schemaHarness('subtask'),
    post = deferred(),
    event = { preventDefault() {} };
  app.context.failPost = true;
  app.context.postWait = post.promise;
  const first = app.save(event);
  await app.save(event);
  assert.equal(app.requests.length, 1);
  post.resolve();
  await first;
  assert.equal(app.context.saved, false);
  assert.equal(app.context.dirty, true);
  assert.equal(app.context.closed, 0);
  assert.equal(app.context.error, 'POST 503');
  app.context.failPost = false;
  app.context.failRefresh = false;
  await app.save(event);
  assert.equal(app.requests.length, 3);
  assert.equal(app.context.closed, 1);
});

function notesHarness() {
  const requests = [],
    context = {
      tag: { id: 1 },
      initial: { api_url: '/api/', url: '/tags/' },
      csrfToken: 'token',
      life: { current: new AbortController() },
      pending: { current: false },
      refreshUrl: { current: null },
      message: 'Nowa notatka',
      editing: 3,
      draft: 'Zmieniona notatka',
      failPost: false,
      failRefresh: true,
      updates: [],
      updated: (data) => context.updates.push(data),
      pageRequest: async (_api, url, _token, _signal, body) => {
        requests.push({ method: body ? 'POST' : 'GET', url, body });
        if (body && context.failPost) throw new Error('POST 503');
        if (!body && context.failRefresh) throw new Error('GET 503');
        return body ? { redirect: '/tags/?page=2' } : { data: { notes: ['Zapisana notatka'] } };
      },
    };
  setters(context, ['Busy', 'Error', 'RefreshFailed', 'Message', 'Editing']);
  return { context, requests, ...execute(noteCallbacks, context) };
}

for (const action of ['add_tag_note', 'edit_tag_note', 'delete_tag_note']) {
  test(`${action} commits once and can retry its read repeatedly`, async () => {
    const app = notesHarness(),
      values = { note_id: '3', message: 'Treść' };
    await app.act(action, values);
    assert.deepEqual(
      app.requests.map((row) => row.method),
      ['POST', 'GET'],
    );
    assert.equal(app.context.refreshFailed, true);
    if (action === 'add_tag_note') assert.equal(app.context.message, '');
    if (action === 'edit_tag_note') assert.equal(app.context.editing, null);
    await app.act(action, values);
    assert.equal(app.requests.length, 2, 'stale mutation controls must stay blocked');
    await app.retryRefresh();
    assert.deepEqual(
      app.requests.map((row) => row.method),
      ['POST', 'GET', 'GET'],
    );
    app.context.failRefresh = false;
    await app.retryRefresh();
    assert.deepEqual(
      app.requests.map((row) => row.method),
      ['POST', 'GET', 'GET', 'GET'],
    );
    assert.equal(app.requests[3].url, '/tags/?page=2');
    assert.equal(app.context.refreshFailed, false);
    assert.equal(app.context.error, '');
    assert.equal(app.context.updates.length, 1);
    await app.retryRefresh();
    assert.equal(app.requests.length, 4);
  });
}

test('failed note POST preserves compose and edit drafts for a real retry', async () => {
  const app = notesHarness();
  app.context.failPost = true;
  await app.act('add_tag_note', { message: 'Nowa notatka' });
  assert.equal(app.context.message, 'Nowa notatka');
  assert.equal(app.context.editing, 3);
  assert.equal(app.context.draft, 'Zmieniona notatka');
  assert.equal(app.context.refreshFailed, false);
  assert.equal(app.requests.length, 1);
  app.context.failPost = false;
  app.context.failRefresh = false;
  await app.act('add_tag_note', { message: 'Nowa notatka' });
  assert.deepEqual(
    app.requests.map((row) => row.method),
    ['POST', 'POST', 'GET'],
  );
  assert.equal(app.context.message, '');
});
