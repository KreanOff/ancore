import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/shared/usePaginatedPage.ts', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react'],
  plugins: [
    {
      name: 'http-boundary',
      setup(build) {
        build.onResolve({ filter: /^\.\/page$/ }, () => ({ path: 'test:page', external: true }));
      },
    },
  ],
  write: false,
});
const require = createRequire(import.meta.url);
const plain = (value) => JSON.parse(JSON.stringify(value));
const url = '/workplaces/w_test/spaces/';
function page(number = 1, query = '') {
  const target = (n) => url + '?q=' + query + '&page=' + n;
  const start = (number - 1) * 50;
  const count = Math.min(50, 105 - start);
  return {
    type: 'space-directory',
    api_url: '/api/v1/pages/',
    url: target(number),
    data: {
      results: Array.from({ length: count }, (_, id) => ({
        id: start + id,
        name: query + (start + id),
      })),
      pagination: {
        count: 105,
        start: start + 1,
        end: start + count,
        next: number < 3 ? target(number + 1) : '',
        previous: number > 1 ? target(number - 1) : '',
      },
    },
  };
}
function harness() {
  let index = 0,
    props = { initial: page(), csrfToken: 'csrf' };
  const values = [],
    effects = [],
    requests = [],
    locations = [];
  const react = {
    useState(initial) {
      const slot = index++;
      if (!(slot in values)) values[slot] = typeof initial === 'function' ? initial() : initial;
      return [
        values[slot],
        (next) => {
          values[slot] = typeof next === 'function' ? next(values[slot]) : next;
        },
      ];
    },
    useRef(initial) {
      const slot = index++;
      return (values[slot] ||= { current: initial });
    },
    useLayoutEffect(callback, deps) {
      const slot = index++,
        previous = effects[slot];
      if (!previous || deps.some((value, n) => value !== previous.deps[n])) {
        previous?.cleanup?.();
        effects[slot] = { deps, cleanup: callback() };
      }
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    AbortController,
    Error,
    require(name) {
      if (name === 'react') return react;
      if (name === 'test:page')
        return {
          abortReadOnNavigation: () => () => {},
          pageRequest(...args) {
            return new Promise((resolve, reject) => requests.push({ args, resolve, reject }));
          },
          setPageLocation: (value) => locations.push(value),
        };
      return require(name);
    },
  });
  return {
    requests,
    locations,
    render(initial) {
      if (initial) props = { ...props, initial };
      index = 0;
      module.exports.usePaginatedPage(props);
      index = 0;
      return module.exports.usePaginatedPage(props);
    },
    unmount() {
      effects.forEach((effect) => effect?.cleanup?.());
    },
  };
}

test('requests one page at a time, replaces rows, and can navigate back', async () => {
  const app = harness();
  let view = app.render();
  view.resultsRef.current = { scrollTop: 800 };
  const pending = view.changePage(view.data.pagination.next);
  await view.changePage(view.data.pagination.next);
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].args[1], page(2).url);
  assert.equal(app.render().data.results.length, 50);
  assert.equal(app.render().loading, true);
  app.requests[0].resolve(page(2));
  await pending;
  view = app.render();
  assert.deepEqual(plain(view.data.results), page(2).data.results);
  assert.equal(app.locations.at(-1), page(2).url);
  assert.equal(view.resultsRef.current.scrollTop, 0);
  const final = view.changePage(view.data.pagination.next);
  app.requests[1].resolve(page(3));
  await final;
  view = app.render();
  await view.changePage(view.data.pagination.next);
  assert.equal(app.requests.length, 2);
  assert.equal(view.data.results.length, 5);
  const back = view.changePage(view.data.pagination.previous);
  app.requests[2].resolve(page(2));
  await back;
  assert.deepEqual(plain(app.render().data.results), page(2).data.results);
  app.unmount();
});

test('failure leaves existing rows and next URL intact; retry succeeds without duplication', async () => {
  const app = harness();
  const pending = app.render().changePage(page(2).url);
  app.requests[0].reject(new Error('Brak połączenia'));
  await pending;
  const failed = app.render();
  assert.equal(failed.error, 'Brak połączenia');
  assert.equal(failed.loading, false);
  assert.equal(failed.data.results.length, 50);
  assert.equal(app.locations.length, 0);
  const retry = failed.changePage(page(2).url);
  app.requests[1].resolve(page(2));
  await retry;
  assert.equal(app.render().data.results.length, 50);
  assert.equal(app.render().error, '');
  app.unmount();
});

test('changing filters cancels the old window and ignores a response that arrives afterwards', async () => {
  const app = harness();
  const pending = app.render().changePage(page(2).url);
  app.render(page(1, 'nowe'));
  assert.equal(app.requests[0].args[3].aborted, true);
  app.requests[0].resolve(page(2));
  await pending;
  const current = app.render();
  assert.equal(current.data.results.length, 50);
  assert.equal(current.data.results[0].name, 'nowe0');
  assert.equal(current.loading, false);
  assert.equal(app.locations.length, 0);
  app.unmount();
});

test('unmount cancels loading and unexpected page types cannot replace the list', async () => {
  const app = harness();
  const pending = app.render().changePage(page(2).url);
  app.requests[0].resolve({ ...page(2), type: 'form' });
  await pending;
  assert.equal(app.render().data.results.length, 50);
  assert.match(app.render().error, /kolejnych wyników/);
  const second = app.render().changePage(page(2).url);
  app.unmount();
  assert.equal(app.requests[1].args[3].aborted, true);
  app.requests[1].resolve(page(2));
  await second;
  assert.equal(app.locations.length, 0);
});
