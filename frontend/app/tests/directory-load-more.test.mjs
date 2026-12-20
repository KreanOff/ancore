import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { transform } from 'esbuild';
import ts from 'typescript';

// Exercise the production loaders with state and transport controlled at their boundaries.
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
      found.set(node.name.text, node.getText().replace(/^export (?=function)/, ''));
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(found.size, names.length);
  return (
    await transform([...found.values()].join('\n') + `\nexport { ${names.join(', ')} };`, {
      loader: 'tsx',
      format: 'cjs',
    })
  ).code;
}
const documents = await callbacks('documents/DirectoryPage.tsx', ['load', 'query', 'url']);
const workLog = await callbacks('tasks/TaskPage.tsx', ['loadTaskList']);
const queryChoice = await callbacks('shared/page.ts', ['mergeQueryChoice']);
function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
function execute(code, context) {
  const module = { exports: {} };
  Object.assign(context, {
    module,
    exports: module.exports,
    AbortController,
    URL,
    URLSearchParams,
    Set,
    encodeURIComponent,
    errorMessage: (error) => error.message,
  });
  vm.runInNewContext(code, context);
  return module.exports;
}
function states(context, names) {
  for (const name of names) {
    const key = name[0].toLowerCase() + name.slice(1);
    context['set' + name] = (value) =>
      (context[key] = typeof value === 'function' ? value(context[key]) : value);
  }
}
function documentHarness() {
  const requests = [],
    locations = [],
    canceledSearches = [];
  const context = {
    props: { initial: { api_url: '/api/page/' }, csrfToken: 'csrf' },
    data: {
      query: '',
      base_url: '/documents/',
      rows: [{ id: 'a' }],
      filter_params: { description: 'Umowy' },
      sort: 'name_asc',
      display: 'list',
      libraries: true,
    },
    actions: { busy: false },
    selected: new Set(['a']),
    search: '',
    desired: { current: '' },
    pendingTarget: { current: undefined },
    scheduledSearch: { current: undefined },
    clearTimeout: (timer) => canceledSearches.push(timer),
    read: { current: undefined },
    serial: { current: 0 },
    retry: { current: '' },
    reading: false,
    pageRequest: async (...args) => {
      requests.push(args);
      return context.response;
    },
    setPageLocation: (...args) => locations.push(args),
  };
  states(context, ['Data', 'Selected', 'Reading', 'PendingSort', 'Error', 'PageError', 'Search']);
  return { context, requests, locations, canceledSearches, ...execute(documents, context) };
}
function logHarness() {
  const requests = [],
    locations = [];
  const data = {
    item: { id: 8, title: 'Displayed task title' },
    work_log: {
      next: '/tasks/T-1/?tab=work-log&work_log_page=2',
      count: 52,
      results: [{ id: 1 }],
    },
  };
  const context = {
    data,
    latest: { current: data },
    initial: { type: 'space-task', api_url: '/api/page/' },
    csrfToken: 'csrf',
    searchTimer: { current: undefined },
    clearTimeout,
    scrollList: { current: undefined },
    listRequest: { current: undefined },
    pendingQuery: { current: undefined },
    actionPending: { current: false },
    life: { current: new AbortController() },
    taskUrl: { current: '/tasks/T-1/' },
    logSelected: new Set([1]),
    location: { origin: 'https://app.test', href: 'https://app.test/tasks/T-1/?tab=comments' },
    pageRequest: async (...args) => {
      requests.push(args);
      return context.response;
    },
    setPageLocation: (...args) => locations.push(args),
  };
  states(context, ['Data', 'LoadingList', 'ListError', 'LogQueryError', 'LogSelected']);
  Object.assign(context, execute(queryChoice, context));
  return { context, requests, locations, ...execute(workLog, context) };
}

test('drive index preserves the separately paged sidebar and clears row selection', async () => {
  const app = documentHarness();
  const sidebar = [{ id: 'a' }, { id: 'b' }];
  const sidebarWindow = { count: 52, page: 2 };
  Object.assign(app.context.data, { sidebar, sidebar_window: sidebarWindow });
  const window = { count: 52, page: 2 };
  app.context.response = {
    type: 'document-directory',
    url: '/documents/?description=Umowy&page=2',
    data: { ...app.context.data, rows: [{ id: 'a' }, { id: 'b' }], window, sidebar },
  };
  await app.load('/documents/?description=Umowy&page=2', true);
  assert.deepEqual(
    app.context.data.rows.map((row) => row.id),
    ['a', 'b'],
  );
  assert.deepEqual([...app.context.selected], []);
  assert.equal(app.context.data.window, window);
  assert.equal(app.context.data.sidebar, sidebar);
  assert.equal(app.context.data.sidebar_window, sidebarWindow);
  assert.deepEqual(app.locations, [['/documents/?description=Umowy&page=2', true]]);
  assert.equal(app.context.read.current, undefined);

  app.query('Raport');
  app.context.scheduledSearch.current = 1;
  app.context.response = {
    type: 'document-directory',
    data: { ...app.context.data, query: 'Raport', rows: [{ id: 'b' }], window, sidebar },
  };
  await app.load(app.url());
  assert.deepEqual(app.canceledSearches, [1]);
  assert.deepEqual(
    app.context.data.rows.map((row) => row.id),
    ['b'],
  );
  assert.equal(app.context.data.sidebar, sidebar);
  assert.equal(app.context.data.sidebar_window, sidebarWindow);
  assert.equal(app.context.selected.size, 0);
});
test('documents reset the visible window on query/filter changes and ignore an older response', async () => {
  const app = documentHarness(),
    waiting = deferred();
  app.context.data.directory_url = '/documents/?sidebar_library_page=2';
  app.context.pageRequest = async () => waiting.promise;
  const pending = app.load('/documents/?page=2', true);
  app.query('nowy');
  waiting.resolve({ type: 'document-directory', data: { query: '', rows: [{ id: 'stale' }] } });
  await pending;
  assert.deepEqual(app.context.data.rows, [{ id: 'a' }]);
  const target = new URL(app.url({ sort: 'name_desc' }), 'https://app.test');
  assert.equal(target.searchParams.get('q'), 'nowy');
  assert.equal(target.searchParams.get('description'), 'Umowy');
  assert.equal(target.searchParams.get('sort'), 'name_desc');
  assert.equal(target.searchParams.get('sidebar_library_page'), '2');
  assert.equal(target.searchParams.has('page'), false);
  assert.equal(app.locations.length, 0);
});
test('filtering inside a Space folder preserves the Documents tab and folder', () => {
  const app = documentHarness();
  Object.assign(app.context.data, {
    directory_url: '/workplaces/w_test/space/team/?view=documents',
    space: { id: 8 },
    libraries: false,
    library: { id: '18' },
    folder: { id: '31' },
    view: 'all',
  });
  app.query('brief');
  const target = new URL(app.url({ starred: 'yes' }), 'https://app.test');
  assert.equal(target.pathname, '/workplaces/w_test/space/team/');
  assert.equal(target.searchParams.get('view'), 'documents');
  assert.equal(target.searchParams.get('folder'), '31');
  assert.equal(target.searchParams.get('q'), 'brief');
  assert.equal(target.searchParams.get('starred'), 'yes');
  assert.equal(target.searchParams.has('library'), false);
});
test('documents preserve visible rows on failure and retry the same window', async () => {
  const app = documentHarness();
  app.context.pageRequest = async () => {
    throw new Error('GET 503');
  };
  await app.load('/documents/?page=2', true);
  assert.equal(app.context.pageError, 'GET 503');
  assert.deepEqual([...app.context.selected], ['a']);
  app.context.pageRequest = async () => ({
    type: 'document-directory',
    data: { libraries: true, query: '', rows: [{ id: 'a' }, { id: 'b' }] },
  });
  await app.load('/documents/?page=2', true);
  assert.equal(app.context.pageError, '');
  assert.equal(app.context.data.rows.length, 2);
});
test('documents do not start overlapping page requests or publish data after unmount', async () => {
  const app = documentHarness(),
    waiting = deferred();
  app.context.pageRequest = async (...args) => {
    app.requests.push(args);
    return waiting.promise;
  };
  const pending = app.load('/documents/?page=2', true);
  await app.load('/documents/?page=2', true);
  assert.equal(app.requests.length, 1);
  app.context.read.current.abort();
  waiting.resolve({ type: 'document-directory', data: { query: '', rows: [] } });
  await pending;
  assert.equal(app.context.data.rows.length, 1);
});
test('worklog page changes clear selection and preserve task details and active tab', async () => {
  const app = logHarness();
  app.context.response = {
    type: 'space-task',
    data: {
      item: { id: 8, title: 'Stale server title' },
      work_log: { results: [{ id: 1 }, { id: 2 }], next: '', count: 2 },
    },
  };
  await app.loadTaskList('work_log', app.context.data.work_log.next);
  assert.equal(app.context.data.item.title, 'Displayed task title');
  assert.equal(app.context.data.work_log.results.length, 2);
  assert.deepEqual([...app.context.logSelected], []);
  assert.equal(app.context.taskUrl.current, '/tasks/T-1/?tab=comments&work_log_page=2');
  assert.equal(app.context.scrollList.current, 'work_log');
  assert.equal(app.locations[0][0].searchParams.get('tab'), 'comments');
});
test('worklog drops an older request after a task refresh and prevents duplicate reads', async () => {
  const app = logHarness(),
    waiting = deferred();
  app.context.pageRequest = async (...args) => {
    app.requests.push(args);
    return waiting.promise;
  };
  const pending = app.loadTaskList('work_log', app.context.data.work_log.next);
  await app.loadTaskList('work_log', app.context.data.work_log.next);
  assert.equal(app.requests.length, 1);
  app.context.latest.current = { work_log: { results: [] } };
  waiting.resolve({
    type: 'space-task',
    data: { item: { id: 8 }, work_log: { results: [{ id: 2 }] } },
  });
  await pending;
  assert.equal(app.context.data.work_log.results[0].id, 1);
  assert.equal(app.locations.length, 0);
});
test('worklog errors leave data intact and release the request for retry', async () => {
  const app = logHarness();
  app.context.pageRequest = async () => {
    throw new Error('GET 503');
  };
  await app.loadTaskList('work_log', app.context.data.work_log.next);
  assert.equal(app.context.listError.list, 'work_log');
  assert.equal(app.context.listError.message, 'GET 503');
  assert.equal(app.context.data.work_log.results.length, 1);
  assert.equal(app.context.listRequest.current, undefined);
});

test('worklog criteria supersede loading and replace only the log window and its URL parameters', async () => {
  const app = logHarness();
  const waiting = deferred();
  const target = '/tasks/T-1/?tab=work-log&work_log_author=4&work_log_sort=longest';
  app.context.location.href += '&work_log_page=2&work_log_limit=40&work_log_q=old';
  app.context.pageRequest = async (...args) => {
    app.requests.push(args);
    if (args[1] !== target) return waiting.promise;
    return {
      type: 'space-task',
      data: { item: { id: 8, title: 'Stale title' }, work_log: { results: [{ id: 9 }], count: 1 } },
    };
  };
  const older = app.loadTaskList('work_log', app.context.data.work_log.next);
  await app.loadTaskList('work_log', target, true);
  assert.equal(app.requests[0][3].aborted, true);
  waiting.resolve({
    type: 'space-task',
    data: { item: { id: 8 }, work_log: { results: [{ id: 1 }, { id: 2 }] } },
  });
  await older;
  assert.equal(app.context.data.item.title, 'Displayed task title');
  assert.deepEqual(
    app.context.data.work_log.results.map(({ id }) => id),
    [9],
  );
  assert.deepEqual([...app.context.logSelected], []);
  assert.equal(app.context.taskUrl.current, target.replace('tab=work-log', 'tab=comments'));
  assert.equal(app.locations.length, 1);
  const [url, push] = app.locations[0];
  assert.equal(push, true);
  assert.equal(url.searchParams.get('tab'), 'comments');
  assert.equal(url.searchParams.get('work_log_author'), '4');
  assert.equal(url.searchParams.get('work_log_sort'), 'longest');
  for (const key of ['work_log_page', 'work_log_limit', 'work_log_q'])
    assert.equal(url.searchParams.has(key), false);
});

test('worklog sort combines with pending author selection and reports one failed read locally', async () => {
  const app = logHarness();
  const waiting = deferred();
  const base = '/tasks/T-1/?tab=work-log';
  const author = base + '&work_log_author=4';
  const sort = base + '&work_log_sort=oldest';
  app.context.pageRequest = async (...args) => {
    app.requests.push(args);
    if (args[1] === author) return waiting.promise;
    throw new Error('Dziennik jest chwilowo niedostępny.');
  };
  const older = app.loadTaskList('work_log', author, true, base);
  await app.loadTaskList('work_log', sort, true, base + '&work_log_sort=latest');
  waiting.resolve({
    type: 'space-task',
    data: { item: { id: 8 }, work_log: { results: [{ id: 2 }] } },
  });
  await older;
  assert.equal(app.requests[1][1], author + '&work_log_sort=oldest');
  assert.equal(app.context.logQueryError, 'Dziennik jest chwilowo niedostępny.');
  assert.equal(app.context.listError, undefined);
  assert.equal(app.context.data.work_log.results[0].id, 1);
  assert.equal(app.locations.length, 0);
});
