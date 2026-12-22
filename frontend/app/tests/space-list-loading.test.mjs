import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { transform } from 'esbuild';
import ts from 'typescript';
import { t } from '../src/shared/i18n.ts';

// Exercise production callbacks with only component state and HTTP controlled.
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
  assert.equal(found.size, names.length, 'all requested source callbacks must exist');
  return (
    await transform([...found.values()].join('\n') + `\nexport { ${names.join(', ')} };`, {
      loader: 'tsx',
      format: 'cjs',
      jsx: 'automatic',
    })
  ).code;
}

const detailCallbacks = await callbacks('spaces/DetailPage.tsx', [
  'lockResults',
  'beginResultRead',
  'readResults',
  'keepVisibleSelection',
  'refreshCurrentResults',
  'mergeItemQuery',
  'updateItemQuery',
  'loadPage',
  'act',
]);
const detailRender = await callbacks('spaces/DetailPage.tsx', ['DetailPage']);
const loadMoreRender = await callbacks('shared/LoadMore.tsx', ['LoadMore']);
const queryCallbacks = await callbacks('spaces/ItemToolbar.tsx', [
  'itemQueryUrl',
  'hasItemFilters',
  'itemFilterValues',
]);
const require = createRequire(import.meta.url);
const path = '/workplaces/w_0123456789abcdefghijklmnop/space/produkt/';
const initialUrl = path + '?view=board&assignee=me&sort=title_asc';
const listUrl = path + '?view=list&assignee=me&sort=title_asc';
const backlogUrl = path + '?view=backlog&assignee=me&sort=title_asc';
const timelineUrl = path + '?view=timeline&assignee=me&sort=title_asc';

function pagedData(view, page = 1) {
  const base = view === 'list' ? listUrl : timelineUrl;
  const snapshot = data(69, 69);
  return {
    ...snapshot,
    view,
    items: snapshot.items.slice(50 * (page - 1), 50 * page),
    pagination: {
      page,
      count: 71,
      total_pages: 2,
      previous: page === 2 ? base + '&page=1' : '',
      next: page === 1 ? base + '&page=2' : '',
    },
    timeline: view === 'timeline' ? { count: 71 } : null,
  };
}

function execute(code, context) {
  const module = { exports: {} };
  vm.runInNewContext(code, {
    t,
    module,
    exports: module.exports,
    require,
    AbortController,
    AbortSignal,
    Error,
    FormData,
    Set,
    URL,
    location: { origin: 'http://localhost' },
    errorMessage: (error) => error.message,
    ...context,
  });
  return module.exports;
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

function data(loaded = 50, count = 115) {
  return {
    space: { id: 7, url: path },
    view: 'board',
    sort: { manual: true },
    filters: { assignee: 'me' },
    columns: [
      {
        key: 'new',
        label: 'Do zrobienia',
        category: 'new',
        count,
        loaded_count: loaded,
        more_url: loaded < count ? initialUrl + '&board_limit_new=' + (loaded + 50) : '',
      },
      { key: 'review', label: 'Do sprawdzenia', count: 2, loaded_count: 2, more_url: '' },
    ],
    items: [
      ...Array.from({ length: loaded }, (_, index) => ({
        id: index + 1,
        status: 'new',
        editable: true,
      })),
      { id: 101, status: 'review', editable: true },
      { id: 102, status: 'review', editable: true },
    ],
  };
}

function backlogData(page = 1, sprintPage = 1) {
  const url = (backlogNumber, sprintNumber) =>
      backlogUrl +
      '&backlog_page_backlog=' +
      backlogNumber +
      '&backlog_page_sprint_5=' +
      sprintNumber,
    sprint = {
      id: 5,
      name: 'Sprint 5',
      state: 'active',
      state_label: 'Aktywny',
      visible_count: 54,
      finished_count: 3,
      pagination: {
        page: sprintPage,
        count: 51,
        total_pages: 2,
        next: sprintPage === 1 ? url(page, 2) : '',
      },
      planning: { total: 54, finished: 3, points: 8, unestimated: 10 },
    };
  return {
    space: { id: 7, url: path, template: 'scrum' },
    view: 'backlog',
    filters: { assignee: 'me' },
    sort: { manual: true },
    columns: [],
    backlog_totals: { total: 75, finished: 0, points: 12, unestimated: 30 },
    backlog_pagination: {
      page,
      count: 75,
      total_pages: 2,
      next: page === 1 ? url(2, sprintPage) : '',
    },
    sprints: [
      sprint,
      {
        ...sprint,
        id: 6,
        name: 'Sprint 6',
        state: 'planned',
        state_label: 'Planowany',
        visible_count: 3,
        finished_count: 1,
        pagination: { page: 1, count: 2, total_pages: 1, next: '' },
        planning: { total: 3, finished: 1, points: 2, unestimated: 1 },
      },
      { ...sprint, id: 7, name: 'Sprint 7', state: 'closed' },
    ],
    items: [
      ...Array.from({ length: page === 1 ? 50 : 25 }, (_, index) => ({
        id: index + 1 + 50 * (page - 1),
        sprint_id: null,
        editable: true,
      })),
      ...Array.from({ length: sprintPage === 1 ? 50 : 1 }, (_, index) => ({
        id: index + 101 + 50 * (sprintPage - 1),
        sprint_id: 5,
        editable: true,
      })),
      { id: 201, sprint_id: 6, editable: true },
      { id: 202, sprint_id: 6, editable: true },
    ],
  };
}

function harness(initialData = data(), url = initialUrl) {
  const requests = [],
    locations = [],
    context = {
      initial: { api_url: '/api/v1/page/', url, data: initialData },
      csrfToken: 'token',
      data: initialData,
      currentUrl: { current: url },
      listScroll: { current: null },
      life: { current: new AbortController() },
      queryRequest: { current: null },
      backgroundRead: { current: null },
      resultsLocked: { current: null },
      pending: { current: false },
      selected: new Set([1, 101]),
      destination: 'board',
      notice: '',
      error: '',
      listError: null,
      loadingStatus: '',
      busy: false,
      queryLoading: false,
      queryError: null,
      nextData: data(100),
      responseType: 'space-detail',
      fail: false,
      motion: { root: { current: { scrollTop: 360 } }, capture() {}, prepareDrop() {} },
      setPageLocation: (url, push) => {
        locations.push(url);
        context.locationPush = push;
      },
      pageRequest: async (api, url, token, signal, body) => {
        const request = { api, url, token, signal, body };
        requests.push(request);
        if (context.requestResult) return context.requestResult(request);
        if (context.wait) await context.wait;
        if (context.fail) throw context.failure || new Error('Brak połączenia');
        return { type: context.responseType, url, data: context.nextData };
      },
    };
  for (const name of [
    'Busy',
    'LoadingStatus',
    'ListError',
    'Data',
    'Selected',
    'Destination',
    'QueryLoading',
    'QueryError',
    'Notice',
    'Error',
    'Dragged',
  ]) {
    const key = name[0].toLowerCase() + name.slice(1);
    context['set' + name] = (value) => {
      context[key] = typeof value === 'function' ? value(context[key]) : value;
    };
  }
  const production = execute(detailCallbacks, context);
  return {
    context,
    requests,
    locations,
    ...production,
    loadColumn: (column) => production.loadPage(column.more_url, column.key),
  };
}

test('filter results update the latest URL and keep older responses out of the mounted page', async () => {
  const app = harness();
  const old = deferred(),
    latest = deferred(),
    oldTarget = initialUrl + '&status=new',
    latestTarget = oldTarget + '&status=review';
  app.context.requestResult = ({ url }) => (url === oldTarget ? old.promise : latest.promise);
  const oldRefresh = app.updateItemQuery(oldTarget);
  const latestRefresh = app.updateItemQuery(latestTarget);
  let oldSettled = false;
  void oldRefresh.then(() => {
    oldSettled = true;
  });
  assert.equal(app.requests[0].signal.aborted, true);
  assert.equal(app.context.queryLoading, true);
  assert.deepEqual(app.locations, []);
  old.resolve({ type: 'space-detail', data: data(3) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    oldSettled,
    false,
    'pending controls retain their selections until the successor finishes',
  );
  assert.equal(app.context.queryLoading, true);
  assert.deepEqual(app.locations, []);

  const filtered = data(5);
  latest.resolve({ type: 'space-detail', data: filtered });
  await Promise.all([oldRefresh, latestRefresh]);
  assert.equal(app.context.data, filtered);
  assert.equal(app.context.currentUrl.current, latestTarget);
  assert.equal(app.context.locationPush, true);
  assert.deepEqual(app.locations, [latestTarget]);
  assert.deepEqual([...app.context.selected], []);
  assert.equal(app.context.destination, '');
  assert.equal(app.context.queryLoading, false);
});

for (const sortFirst of [true, false]) {
  test(`rapid ${sortFirst ? 'sort then filter' : 'filter then sort'} retains both changes`, async () => {
    const app = harness();
    const older = deferred();
    const filtered = initialUrl + '&status=new&status=review';
    const sorted = sortFirst
      ? initialUrl.replace('title_asc', 'number_desc')
      : initialUrl.replace('&sort=title_asc', '');
    const first = sortFirst ? sorted : filtered;
    const second = sortFirst ? filtered : sorted;
    app.context.requestResult = ({ url }) =>
      url === first ? older.promise : { type: 'space-detail', data: data(5) };
    const firstRefresh = app.updateItemQuery(first, sortFirst ? 'sort' : 'filter');
    await app.updateItemQuery(second, sortFirst ? 'filter' : 'sort');
    older.resolve({ type: 'space-detail', data: data(3) });
    await firstRefresh;
    assert.equal(app.requests[0].signal.aborted, true);
    const params = new URL(app.locations[0], 'http://localhost').searchParams;
    assert.deepEqual(params.getAll('status'), ['new', 'review']);
    assert.equal(params.get('sort'), sortFirst ? 'number_desc' : null);
    assert.equal(params.get('assignee'), 'me');
    assert.equal(app.locations.length, 1);
  });
}

test('a failed sort keeps the applied URL and retries with the sorting action', async () => {
  const app = harness();
  const previous = app.context.data;
  const target = initialUrl.replace('title_asc', 'number_desc');
  app.context.fail = true;
  await app.updateItemQuery(target, 'sort');
  assert.equal(app.context.data, previous);
  assert.equal(app.context.currentUrl.current, initialUrl);
  assert.deepEqual(app.locations, []);
  assert.equal(app.context.queryError.operation, 'sort');
  assert.match(app.context.queryError.message, /Nie udało się posortować zadań/);
  app.context.fail = false;
  await app.updateItemQuery(app.context.queryError.target, app.context.queryError.operation);
  assert.deepEqual(app.locations, [target]);
  assert.equal(app.context.notice, 'Zaktualizowano kolejność zadań.');
});

test('a failed filter refresh keeps applied results and URL until the same request is retried', async () => {
  const app = harness();
  const previous = app.context.data;
  const target = initialUrl + '&status=new';
  app.context.fail = true;
  await app.updateItemQuery(target);
  assert.equal(app.context.data, previous);
  assert.equal(app.context.currentUrl.current, initialUrl);
  assert.deepEqual(app.locations, []);
  assert.equal(app.context.queryError.message, 'Brak połączenia');
  app.context.fail = false;
  await app.updateItemQuery(app.context.queryError.target);
  assert.deepEqual(
    app.requests.map(({ url }) => url),
    [target, target],
  );
  assert.equal(app.context.queryError, null);
  assert.equal(app.context.currentUrl.current, target);
});

test('a filter refresh supersedes a pending load without publishing its expanded window', async () => {
  const app = harness();
  const older = deferred();
  const target = initialUrl + '&priority=high';
  const next = data(5);
  app.context.requestResult = ({ url }) =>
    url === target ? { type: 'space-detail', data: next } : older.promise;
  const more = app.loadColumn(app.context.data.columns[0]);
  await app.updateItemQuery(target);
  assert.equal(app.requests[0].signal.aborted, true);
  older.resolve({ type: 'space-detail', data: data(100) });
  await more;
  assert.equal(app.context.data, next);
  assert.deepEqual(app.locations, [target]);
  assert.equal(app.context.listError, null);
});

test('a passive board refresh cannot overwrite newer filtered data', async () => {
  const boardUrl = path + '?view=board';
  const previous = { ...data(), view: 'board' };
  const app = harness(previous, boardUrl);
  const older = deferred();
  const target = boardUrl + '&priority=high';
  const next = { ...data(5), view: 'board' };
  app.context.requestResult = ({ url }) =>
    url === target ? { type: 'space-detail', data: next } : older.promise;
  const refresh = app.refreshCurrentResults('Nie udało się odświeżyć tablicy.');
  await app.updateItemQuery(target);
  assert.equal(app.requests[0].signal.aborted, true);
  older.resolve({ type: 'space-detail', data: previous });
  assert.equal(await refresh, false);
  assert.equal(app.context.data, next);
  assert.deepEqual(app.locations, [target]);
});

test('a pending write completes before the latest filtered view reads its results', async () => {
  const app = harness();
  const saving = deferred();
  const writeUrl = path + 'items/4/action/';
  const firstTarget = initialUrl + '&status=new';
  const latestTarget = firstTarget + '&status=review';
  const next = data(5);
  app.context.requestResult = ({ url }) =>
    url === writeUrl
      ? saving.promise
      : { type: 'space-detail', data: url === latestTarget ? next : data(100) };
  const action = app.act(writeUrl, { action: 'delete' });
  const firstRefresh = app.updateItemQuery(firstTarget);
  const latestRefresh = app.updateItemQuery(latestTarget);
  assert.deepEqual(
    app.requests.map(({ url }) => url),
    [writeUrl],
  );
  saving.resolve({ saved: true });
  await Promise.all([action, firstRefresh, latestRefresh]);
  assert.deepEqual(
    app.requests.map(({ url }) => url),
    [writeUrl, initialUrl, latestTarget],
  );
  assert.equal(app.context.data, next);
  assert.deepEqual(app.locations, [latestTarget]);
});

for (const [view, url] of [
  ['list', listUrl],
  ['timeline', timelineUrl],
]) {
  test(view + ' replaces rows, clears missing selections and records the chosen page', async () => {
    const first = pagedData(view);
    const app = harness(first, url);
    app.context.selected = new Set([1]);
    app.context.nextData = pagedData(view, 2);
    await app.loadPage(first.pagination.next, view);
    assert.equal(app.context.data.items.length, 21);
    assert.ok(!app.context.data.items.some((item) => item.id === 1));
    assert.deepEqual([...app.context.selected], []);
    assert.equal(app.context.currentUrl.current, first.pagination.next);
    assert.equal(app.context.listScroll.current, view);
    assert.equal(app.context.locationPush, true);
    app.context.nextData = first;
    await app.loadPage(app.context.data.pagination.previous, view);
    assert.deepEqual(app.context.data, first);
  });

  test(view + ' paging error leaves the current results intact until retry', async () => {
    const previous = pagedData(view),
      app = harness(previous, url);
    app.context.fail = true;
    await app.loadPage(previous.pagination.next, view);
    assert.equal(app.context.data, previous);
    assert.equal(app.context.currentUrl.current, url);
    assert.equal(app.context.listError.key, view);
    app.context.fail = false;
    app.context.nextData = pagedData(view, 2);
    await app.loadPage(previous.pagination.next, view);
    assert.deepEqual(
      app.requests.map((request) => request.url),
      [previous.pagination.next, previous.pagination.next],
    );
    assert.equal(app.context.listError, null);
    assert.equal(app.context.data.items.length, 21);
  });
}

test('removing the final task on a page updates the URL to the corrected page', async () => {
  const app = harness(pagedData('list', 2), listUrl + '&page=2');
  const corrected = listUrl + '&page=1';
  app.context.requestResult = ({ body }) =>
    body ? { saved: true } : { type: 'space-detail', url: corrected, data: pagedData('list') };
  await app.act(path + 'tasks/PRO-51/', { action: 'delete' });
  assert.equal(app.context.currentUrl.current, corrected);
  assert.deepEqual(app.locations, [corrected]);
  assert.equal(app.context.data.pagination.page, 1);
});

test('loading a status preserves its existing rows, full total and other status windows', async () => {
  const app = harness(),
    before = app.context.data.items.map((item) => item.id),
    column = app.context.data.columns[0];
  await app.loadColumn(column);
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].url, column.more_url);
  assert.equal(app.requests[0].body, undefined);
  assert.equal(app.context.data.columns[0].loaded_count, 100);
  assert.equal(app.context.data.columns[0].count, 115);
  assert.deepEqual(app.context.data.columns[1], data().columns[1]);
  const ids = app.context.data.items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(before.every((id) => ids.includes(id)));
  assert.deepEqual([...app.context.selected], [1, 101]);
  assert.equal(app.context.currentUrl.current, column.more_url);
  assert.equal(app.context.listScroll.current, null);
  assert.deepEqual(app.locations, [column.more_url]);
  assert.equal(app.context.pending.current, false);
  assert.equal(app.context.busy, false);
});

test('the final partial batch consumes only the remaining tasks and cannot load again', async () => {
  const app = harness(data(50, 51));
  app.context.nextData = data(51, 51);
  await app.loadColumn(app.context.data.columns[0]);
  assert.equal(app.context.data.columns[0].loaded_count, 51);
  assert.equal(app.context.data.columns[0].count, 51);
  assert.equal(app.context.data.items.filter((item) => item.status === 'new').length, 51);
  assert.equal(app.context.data.columns[0].more_url, '');
  await app.loadColumn(app.context.data.columns[0]);
  assert.equal(app.requests.length, 1);
});

test('double clicks and mutations cannot overlap an in-flight load', async () => {
  const app = harness(),
    request = deferred(),
    column = app.context.data.columns[0];
  app.context.wait = request.promise;
  const first = app.loadColumn(column);
  assert.equal(app.context.busy, true);
  assert.equal(app.context.loadingStatus, column.key);
  await app.loadColumn(column);
  await app.act(path + 'tasks/PRO-1/action/', { action: 'status', status: 'review' });
  assert.equal(app.requests.length, 1);
  request.resolve();
  await first;
  assert.equal(app.context.pending.current, false);
  assert.equal(app.context.busy, false);
});

test('failed loading keeps the rows, selection and URL available for the same retry', async () => {
  const app = harness(),
    previous = app.context.data,
    column = previous.columns[0];
  app.context.fail = true;
  await app.loadColumn(column);
  assert.equal(app.context.data, previous);
  assert.deepEqual([...app.context.selected], [1, 101]);
  assert.equal(app.context.currentUrl.current, initialUrl);
  assert.deepEqual(app.locations, []);
  assert.ok(app.context.listError);
  assert.equal(app.context.pending.current, false);
  assert.equal(app.context.busy, false);
  app.context.fail = false;
  await app.loadColumn(column);
  assert.deepEqual(
    app.requests.map((request) => request.url),
    [column.more_url, column.more_url],
  );
  assert.equal(app.context.data.columns[0].loaded_count, 100);
  assert.equal(app.context.currentUrl.current, column.more_url);
  assert.deepEqual([...app.context.selected], [1, 101]);
  assert.equal(Boolean(app.context.listError), false);
});

test('a request timeout reports a Polish error and permits retry without losing loaded tasks', async () => {
  const app = harness(),
    previous = app.context.data,
    column = previous.columns[0];
  app.context.fail = true;
  app.context.failure = Object.assign(new Error('signal timed out'), { name: 'TimeoutError' });
  await app.loadColumn(column);
  assert.equal(app.context.listError.key, column.key);
  assert.equal(app.context.listError.message, 'Serwer nie odpowiedział na czas. Spróbuj ponownie.');
  assert.equal(app.context.data, previous);
  assert.deepEqual([...app.context.selected], [1, 101]);
  assert.equal(app.context.currentUrl.current, initialUrl);
  assert.deepEqual(app.locations, []);
  assert.equal(app.context.pending.current, false);
  assert.equal(app.context.busy, false);
  assert.equal(app.context.loadingStatus, '');
  app.context.fail = false;
  await app.loadColumn(column);
  assert.deepEqual(
    app.requests.map((request) => request.url),
    [column.more_url, column.more_url],
  );
  assert.equal(app.context.data.columns[0].loaded_count, 100);
  assert.equal(app.context.listError, null);
});

test('a response from another page type does not replace the task list', async () => {
  const app = harness(),
    previous = app.context.data;
  app.context.responseType = 'form';
  await app.loadColumn(previous.columns[0]);
  assert.equal(app.context.data, previous);
  assert.equal(app.context.currentUrl.current, initialUrl);
  assert.deepEqual(app.locations, []);
  assert.ok(app.context.listError);
});

for (const invalid of [{ view: 'list' }, { view: 'backlog' }, { space: { id: 8 } }]) {
  test(`a response with another ${Object.keys(invalid)[0]} preserves the current list`, async () => {
    const app = harness(),
      previous = app.context.data;
    Object.assign(app.context.nextData, invalid);
    await app.loadColumn(previous.columns[0]);
    assert.equal(app.context.data, previous);
    assert.equal(app.context.currentUrl.current, initialUrl);
    assert.deepEqual(app.locations, []);
    assert.ok(app.context.listError);
  });
}

test('loading retains read-only selections and drops only tasks absent from the refreshed list', async () => {
  const app = harness();
  app.context.selected = new Set([1, 2, 101]);
  app.context.nextData.items = app.context.nextData.items.filter((item) => item.id !== 2);
  app.context.nextData.items.find((item) => item.id === 101).editable = false;
  await app.loadColumn(app.context.data.columns[0]);
  assert.deepEqual([...app.context.selected], [1, 101]);
});

for (const fail of [false, true]) {
  test(`leaving the page ignores a late ${fail ? 'failed' : 'successful'} load`, async () => {
    const app = harness(),
      previous = app.context.data,
      request = deferred();
    app.context.wait = request.promise;
    app.context.fail = fail;
    const loading = app.loadColumn(previous.columns[0]);
    app.context.life.current.abort();
    request.resolve();
    await loading;
    assert.equal(app.requests[0].signal.aborted, true);
    assert.equal(app.context.data, previous);
    assert.equal(app.context.currentUrl.current, initialUrl);
    assert.deepEqual(app.locations, []);
    assert.deepEqual([...app.context.selected], [1, 101]);
    assert.equal(Boolean(app.context.listError), false);
  });
}

test('a task action refreshes the expanded URL instead of resetting the column to fifty', async () => {
  const app = harness(),
    column = app.context.data.columns[0];
  await app.loadColumn(column);
  const actionUrl = path + 'tasks/PRO-1/action/';
  await app.act(actionUrl, { action: 'status', status: 'review' });
  assert.equal(app.requests.length, 3);
  assert.equal(app.requests[1].url, actionUrl);
  assert.equal(app.requests[1].body.get('action'), 'status');
  assert.equal(app.requests[2].url, column.more_url);
  assert.equal(app.requests[2].body, undefined);
  assert.equal(app.context.data.columns[0].loaded_count, 100);
});

test('a successful action refresh clears an earlier loading error without retrying its failed URL', async () => {
  const app = harness(),
    column = app.context.data.columns[0];
  app.context.fail = true;
  await app.loadColumn(column);
  assert.equal(app.context.listError.key, column.key);
  assert.equal(app.context.currentUrl.current, initialUrl);
  app.context.fail = false;
  app.context.nextData = data();
  const actionUrl = path + 'tasks/PRO-1/action/';
  await app.act(actionUrl, { action: 'status', status: 'review' });
  assert.deepEqual(
    app.requests.map((request) => request.url),
    [column.more_url, actionUrl, initialUrl],
  );
  assert.equal(app.context.data, app.context.nextData);
  assert.equal(app.context.listError, null);
  assert.equal(app.context.error, '');
  assert.equal(app.context.busy, false);
});

test('backlog and sprint page changes only affect their own group and retain other selections', async () => {
  const previous = backlogData(),
    app = harness(previous, backlogUrl);
  const target = previous.backlog_pagination.next;
  app.context.nextData = backlogData(2);
  await app.loadPage(target, 'backlog');
  assert.equal(app.requests[0].url, target);
  assert.equal(app.context.data.backlog_pagination.page, 2);
  assert.equal(app.context.data.backlog_totals.total, 75);
  assert.deepEqual(
    app.context.data.items.filter((item) => item.sprint_id !== null),
    previous.items.filter((item) => item.sprint_id !== null),
  );
  assert.deepEqual([...app.context.selected], [101]);
  assert.equal(app.context.listScroll.current, 'backlog');
  const sprintTarget = app.context.data.sprints[0].pagination.next;
  app.context.nextData = backlogData(2, 2);
  await app.loadPage(sprintTarget, 'sprint_5');
  assert.equal(
    new URL(sprintTarget, 'http://localhost').searchParams.get('backlog_page_backlog'),
    '2',
  );
  assert.equal(app.context.data.backlog_pagination.page, 2);
  assert.equal(app.context.data.sprints[0].pagination.page, 2);
  assert.equal(app.context.data.items.filter((item) => item.sprint_id === 5).length, 1);
  assert.equal(app.context.listScroll.current, 'sprint_5');
  assert.deepEqual([...app.context.selected], []);
  assert.deepEqual(app.locations, [target, sprintTarget]);
  await app.act(path + 'tasks/PRO-1/action/', { action: 'status', status: 'review' });
  assert.equal(app.requests[3].url, sprintTarget);
});

test('failed sprint loading keeps the backlog and selection intact for retry', async () => {
  const previous = backlogData(2),
    app = harness(previous, backlogUrl + '&backlog_page_backlog=2'),
    target = previous.sprints[0].pagination.next,
    previousUrl = app.context.currentUrl.current;
  app.context.fail = true;
  await app.loadPage(target, 'sprint_5');
  assert.equal(app.context.data, previous);
  assert.deepEqual([...app.context.selected], [1, 101]);
  assert.equal(app.context.currentUrl.current, previousUrl);
  assert.deepEqual(app.locations, []);
  assert.equal(app.context.listError.key, 'sprint_5');
  assert.equal(app.context.pending.current, false);
  assert.equal(app.context.busy, false);
  app.context.fail = false;
  app.context.nextData = backlogData(2, 2);
  await app.loadPage(target, 'sprint_5');
  assert.deepEqual(
    app.requests.map((request) => request.url),
    [target, target],
  );
  assert.equal(app.context.currentUrl.current, target);
  assert.equal(app.context.data.backlog_pagination.page, 2);
  assert.equal(app.context.listError, null);
});

for (const invalid of ['list', 'space', 'type']) {
  test(`a ${invalid} response cannot replace the current backlog`, async () => {
    const previous = backlogData(),
      app = harness(previous, backlogUrl);
    app.context.nextData = backlogData(2);
    if (invalid === 'list') app.context.nextData.view = 'list';
    if (invalid === 'space') app.context.nextData.space.id = 8;
    if (invalid === 'type') app.context.responseType = 'form';
    await app.loadPage(previous.backlog_pagination.next, 'backlog');
    assert.equal(app.context.data, previous);
    assert.equal(app.context.currentUrl.current, backlogUrl);
    assert.deepEqual(app.locations, []);
    assert.equal(app.context.listError.key, 'backlog');
  });
}

for (const view of ['list', 'backlog', 'timeline', 'board']) {
  for (const values of [{ priority: 'high' }, { sort: 'title_desc' }, { status: '' }]) {
    test(`changing ${Object.keys(values)[0]} in ${view} resets all group windows and retains the scoped context`, () => {
      const { itemQueryUrl } = execute(queryCallbacks, {});
      const result = itemQueryUrl(
        (view === 'list'
          ? listUrl
          : view === 'board'
            ? initialUrl
            : view === 'backlog'
              ? backlogUrl
              : timelineUrl) +
          '&status=new&page=3&board_limit_new=100&board_limit_review=100&backlog_page_backlog=2&backlog_page_sprint_5=2&timeline_limit=60&other=keep',
        values,
      );
      const target = new URL(result, 'http://localhost');
      assert.equal(target.pathname, path);
      assert.equal(target.searchParams.get('view'), view);
      assert.equal(target.searchParams.get('assignee'), 'me');
      assert.equal(target.searchParams.get('other'), 'keep');
      assert.equal(target.searchParams.has('page'), false);
      assert.equal(target.searchParams.has('timeline_limit'), false);
      assert.equal(
        [...target.searchParams.keys()].some(
          (key) => key.startsWith('board_limit_') || key.startsWith('backlog_page_'),
        ),
        false,
      );
      for (const [key, value] of Object.entries(values))
        assert.equal(target.searchParams.get(key), value || null);
    });
  }
}

const { LoadMore } = execute(loadMoreRender, { PAGE_SIZE: 50 });
const { hasItemFilters } = execute(queryCallbacks, {});

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  if (element.type === LoadMore) return [element, ...nodes(LoadMore(element.props))];
  return [element, ...nodes(element.props?.children)];
}

function renderDetail(initialData, url = initialUrl, selected = new Set()) {
  const { DetailPage } = execute(detailRender, {
    useState: (initial) => [initial instanceof Set ? selected : initial, () => {}],
    useRef: (initial) => ({ current: initial }),
    useMemo: (create) => create(),
    useCallback: (callback) => callback,
    useEffect() {},
    useLayoutEffect() {},
    useItemMotion: () => ({ root: { current: null } }),
    SpaceHeader: 'SpaceHeader',
    Avatar: 'Avatar',
    Icon: 'Icon',
    ItemToolbar: 'ItemToolbar',
    ToolbarSelectionActions: 'ToolbarSelectionActions',
    Select: 'Select',
    hasItemFilters,
    Timeline: 'Timeline',
    StatusGroup: 'StatusGroup',
    ItemRow: 'ItemRow',
    ItemCard: 'ItemCard',
    EmptyState: 'EmptyState',
    LoadMore,
    Pagination: 'Pagination',
    dateLabel: (value) => value || '',
  });
  return DetailPage({ initial: { data: initialData, url }, csrfToken: 'token' });
}

test('only an unfiltered empty task list has an illustration', () => {
  for (const [filters, illustrated] of [
    [{ q: '' }, true],
    [{ q: 'raport' }, false],
    [{ assignee: 'me' }, false],
  ]) {
    const snapshot = { ...pagedData('list'), filters, items: [], columns: [] };
    const empty = nodes(renderDetail(snapshot)).find((node) => node.type === 'EmptyState');
    assert.equal(empty.props.showIllustration, illustrated);
  }
});

test('empty backlog and sprint only suggest actions to editors', () => {
  const snapshot = { ...backlogData(), filters: {}, items: [] };
  snapshot.sprints[0].finished_count = 0;
  for (const can_edit of [true, false]) {
    const empty = nodes(renderDetail({ ...snapshot, can_edit }, backlogUrl))
      .filter((node) => node.props?.className === 'tasks-empty-section')
      .map((node) => node.props.children);
    assert.ok(empty.length > 1);
    assert.equal(
      empty.some((message) => message.includes('Dodaj zadanie')),
      can_edit,
    );
    assert.equal(
      empty.some((message) => message.includes('Przeciągnij zadania')),
      can_edit,
    );
  }
});

test('list and backlog retain both selection commands for multiple or read-only rows', () => {
  for (const snapshot of [pagedData('list'), backlogData()]) {
    snapshot.can_edit = true;
    Object.assign(snapshot.items[0], { url: '/task/1/', edit_url: '/task/1/edit/' });
    snapshot.items[1].editable = false;
    for (const [ids, disabled] of [
      [[1], false],
      [[1, 2], true],
      [[2], true],
    ]) {
      const tree = nodes(renderDetail(snapshot, path, new Set(ids)));
      const toolbar = tree.find((node) => node.type === 'ItemToolbar').props;
      assert.equal(toolbar.selectionCount, ids.length);
      assert.equal(toolbar.selectionActions.type, 'ToolbarSelectionActions');
      assert.equal(toolbar.selectionActions.props.edit.disabled, disabled);
      assert.equal(toolbar.selectionActions.props.remove.disabled, disabled);
      assert.equal(!!toolbar.selectionTools, snapshot.view === 'backlog');
    }
  }
});

test('timeline uses the same pager and blocks paging during date changes', () => {
  const snapshot = pagedData('timeline');
  const timeline = nodes(renderDetail(snapshot, timelineUrl)).find(
    (node) => node.type === 'Timeline',
  );
  assert.equal(timeline.props.pageControl(false).type, 'Pagination');
  assert.equal(timeline.props.pageControl(false).props.data, snapshot.pagination);
  assert.equal(timeline.props.pageControl(false).props.disabled, false);
  assert.equal(timeline.props.pageControl(true).props.disabled, true);
});

test('the task list has one pager and only renders groups represented on the current page', () => {
  const snapshot = pagedData('list');
  const tree = nodes(renderDetail(snapshot, listUrl));
  const groups = tree.filter((node) => node.type === 'StatusGroup');
  const pagers = tree.filter((node) => node.type === 'Pagination');
  assert.equal(pagers.length, 1);
  assert.equal(pagers[0].props.data, snapshot.pagination);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].props.count, 69);
  assert.equal(tree.filter((node) => node.type === 'ItemRow').length, 50);
  assert.equal(
    tree.some((node) => node.type === LoadMore),
    false,
  );
});

test('each board column can load more cards independently', () => {
  const tree = nodes(renderDetail(data(50, 51))),
    groups = tree.filter((node) => node.type === 'StatusGroup'),
    more = tree.filter(
      (node) => node.type === 'button' && node.props.className?.includes('work-list-more'),
    );
  assert.deepEqual(
    groups.map((group) => group.props.count),
    [51, 2],
  );
  assert.equal(more.length, 1, 'the completed small group needs no loading control');
  assert.equal(more[0].props['aria-label'], 'Pokaż więcej: Do zrobienia (50 / 51)');
  assert.equal(more[0].props['aria-disabled'], false);
  assert.equal(
    tree.some((node) => node.type === 'Pagination'),
    false,
  );
});

test('the final loading control remains focusable with a complete total after the last batch', () => {
  const tree = nodes(renderDetail(data(51, 51))),
    more = tree.find(
      (node) => node.type === 'button' && node.props.className?.includes('work-list-more'),
    );
  assert.ok(more);
  assert.equal(more.props['aria-label'], 'Wszystkie zadania: Do zrobienia (51 / 51)');
  assert.equal(more.props['aria-disabled'], true);
  assert.notEqual(
    more.props.disabled,
    true,
    'the focused button must not disappear or become unfocusable',
  );
  more.props.onClick();
});

test('backlog and open sprints show separate pagers with full counts', () => {
  const tree = nodes(renderDetail(backlogData(), backlogUrl)),
    groups = tree.filter((node) => node.type === 'StatusGroup'),
    controls = tree.filter((node) => node.type === 'Pagination');
  const labels = [
    ['Sprint 5', 51],
    ['Sprint 6', 2],
    ['Backlog', 75],
  ];
  assert.deepEqual(
    groups.map(({ props }) => [props.label, props.count]),
    labels,
  );
  assert.deepEqual(
    controls.map(({ props }) => [props.label, props.data.count]),
    labels,
  );
  assert.equal(
    tree.some((node) => node.type === LoadMore),
    false,
  );
});

for (const searchFirst of [true, false]) {
  test(`task search ${searchFirst ? 'before' : 'after'} filtering retains both requests' criteria`, async () => {
    const app = harness();
    const older = deferred();
    const filter = initialUrl + '&status=new&status=review';
    const search = initialUrl + '&q=Korekta';
    const first = searchFirst ? search : filter;
    app.context.requestResult = ({ url }) =>
      url === first ? older.promise : { type: 'space-detail', data: data(5) };
    const pending = app.updateItemQuery(first, searchFirst ? 'search' : 'filter');
    await app.updateItemQuery(searchFirst ? filter : search, searchFirst ? 'filter' : 'search');
    older.resolve({ type: 'space-detail', data: data(3) });
    await pending;
    assert.equal(app.requests[0].signal.aborted, true);
    assert.equal(app.locations.length, 1);
    const params = new URL(app.locations[0], 'http://localhost').searchParams;
    assert.deepEqual(params.getAll('status'), ['new', 'review']);
    assert.equal(params.get('q'), 'Korekta');
    assert.equal(params.get('sort'), 'title_asc');
  });
}
