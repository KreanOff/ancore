import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

// Exercise the shared menu's real callbacks; only React state and navigation are boundaries.
const bundle = await build({
  entryPoints: [new URL('../src/spaces/ItemToolbar.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', '../shared/page'],
  write: false,
});
const require = createRequire(import.meta.url);

function harness(data, url = '/space/produkt/?view=overview', component = 'ItemFiltering') {
  const states = [],
    refs = [],
    requests = [],
    navigations = [];
  let cursor = 0,
    refCursor = 0;
  const react = {
    ...require('react'),
    useId: () => 'filter-options',
    useRef(initial) {
      return (refs[refCursor++] ||= { current: initial });
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [
        states[index],
        (value) => {
          states[index] = typeof value === 'function' ? value(states[index]) : value;
        },
      ];
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    URL,
    location: { origin: 'http://localhost' },
    requestAnimationFrame: () => {},
    require: (name) =>
      name === 'react'
        ? react
        : name === '../shared/page'
          ? { navigate: (target) => navigations.push(target) }
          : require(name),
  });
  return {
    navigations,
    requests,
    render(next = {}) {
      cursor = 0;
      refCursor = 0;
      data = { ...data, ...next };
      const filter = module.exports[component]({
        data,
        sort: data.sort,
        url,
        onFilterUrlChange(target) {
          navigations.push(target);
          return new Promise((resolve, reject) => requests.push({ resolve, reject }));
        },
      });
      const dropdown = filter.type(filter.props);
      return { dropdown, menu: dropdown.props.children };
    },
  };
}

function sortHarness() {
  const sort = {
    value: 'rank_asc',
    default: 'rank_asc',
    field: 'rank',
    direction: 'asc',
    label: 'Kolejność ręczna',
    fields: [
      { value: 'rank', label: 'Kolejność ręczna', icon: 'list-ordered' },
      { value: 'title', label: 'Tytuł', icon: 'align-left' },
    ],
  };
  return harness(
    { sort },
    '/workplaces/przyklad/space/produkt/?view=list&status=new&status=closed&q=Projekt&list_limit_new=40',
    'ItemSorting',
  );
}

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  return [element, ...nodes(element.props?.children)];
}
function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  if (typeof element !== 'object') return String(element);
  return text(element.props?.children);
}
function button(tree, label) {
  const match = nodes(tree).find(
    (node) =>
      node.type === 'button' && (node.props['aria-label'] === label || text(node) === label),
  );
  assert.ok(match, `Missing button: ${label}`);
  return match;
}
function search(tree, label, value) {
  const input = nodes(tree).find(
    (node) => node.type === 'input' && node.props['aria-label'] === label,
  );
  assert.ok(input);
  if (value !== undefined) input.props.onChange({ target: { value } });
  return input;
}
function fieldButtons(tree) {
  return nodes(tree).filter((node) => node.type === 'button' && node.props['data-filter-field']);
}
function optionsPane(tree) {
  return nodes(tree).find((node) => node.props?.className === 'space-task-query__options');
}
function choices(tree) {
  return nodes(tree).filter((node) => node.type === 'button' && node.props.role === 'checkbox');
}
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function data(filters = {}) {
  return freeze({
    filters: {
      q: 'Projekt',
      work_type: '',
      assignee: '',
      status: '',
      priority: '',
      summary: '',
      ...filters,
    },
    summary_filter_label: 'Otwarte zadania',
    status_appearance: { closed: { color: '#8a909a', icon: 'circle-check' } },
    filter_options: {
      work_type: [
        ['', 'Wszystkie typy'],
        ['task', 'Zadanie'],
        ['bug', 'Błąd'],
      ],
      assignee: [
        ['', 'Wszyscy wykonawcy'],
        ['me', 'Przypisane do mnie'],
        ['unassigned', 'Nieprzypisane'],
        ['17', 'Żaneta Śliwa'],
      ],
      status: [
        ['', 'Wszystkie statusy'],
        ['new', 'Do zrobienia'],
        ['in_progress', 'W toku'],
        ['closed', 'Gotowe'],
      ],
      priority: [
        ['', 'Wszystkie priorytety'],
        ['high', 'Wysoki'],
        ['low', 'Niski'],
      ],
    },
  });
}

test('filter-only component exposes its fields without sorting controls or a sort contract', () => {
  const { dropdown, menu } = harness(data()).render();
  assert.equal(dropdown.props.label, 'Filtrowanie zadań');
  assert.equal(dropdown.props.role, 'dialog');
  assert.equal(dropdown.props.triggerClassName.includes('is-active'), false);
  assert.equal(text(dropdown.props.trigger), 'Filtruj');
  assert.deepEqual(
    fieldButtons(menu).map((node) => node.props['aria-label']),
    ['Filtr: Typ zgłoszenia', 'Filtr: Wykonawca', 'Filtr: Status', 'Filtr: Priorytet'],
  );
  assert.equal(nodes(menu).filter((node) => node.type === 'input').length, 1);
  assert.equal(search(optionsPane(menu), 'Szukaj typu zgłoszenia').props.value, '');
  assert.equal(button(menu, 'Filtr: Typ zgłoszenia').props['aria-pressed'], true);
  assert.deepEqual(choices(menu).map(text), ['Wszystkie typy', 'Zadanie', 'Błąd']);
  assert.doesNotMatch(
    text(menu) + text(dropdown.props.trigger),
    /Sortowanie|Domyślnie|Zastosuj filtry/,
  );
  assert.equal(button(menu, 'Wyczyść wszystkie filtry').props['aria-disabled'], true);
});

test('active count includes the summary drill-down and field labels remain on one line', () => {
  const { dropdown, menu } = harness(
    data({
      work_type: 'bug',
      assignee: '17',
      status: 'closed',
      priority: 'high',
      summary: 'open',
    }),
  ).render();
  const count = nodes(dropdown.props.trigger).find(
    (node) => node.props?.['aria-label'] === 'Aktywne filtry: 5',
  );
  assert.equal(text(count), '5');
  assert.equal(dropdown.props.triggerClassName.includes('is-active'), true);
  for (const field of ['Typ zgłoszenia', 'Wykonawca', 'Status', 'Priorytet']) {
    assert.equal(text(button(menu, `Filtr: ${field}`)), field);
  }
  assert.equal(text(button(menu, 'Usuń filtr: Otwarte zadania')), 'Podsumowanie');
  const footer = nodes(menu).find((node) => node.props?.className === 'space-task-query__footer');
  assert.ok(button(footer, 'Wyczyść wszystkie filtry'));
});

test('option search leaves the fields visible and clears when changing fields', () => {
  const app = harness(data({ priority: 'high' }));
  let view = app.render();
  assert.equal(button(view.menu, 'Filtr: Priorytet').props['aria-pressed'], true);
  button(view.menu, 'Filtr: Priorytet').props.onClick();
  view = app.render();
  assert.equal(optionsPane(view.menu).props['data-space-query-show-options'], '');
  assert.deepEqual(choices(view.menu).map(text), ['Wszystkie priorytety', 'Wysoki', 'Niski']);
  assert.equal(button(view.menu, 'Wysoki').props['aria-checked'], true);
  search(view.menu, 'Szukaj priorytetu', '  WYS  ');
  assert.deepEqual(choices(app.render().menu).map(text), ['Wysoki']);
  search(app.render().menu, 'Szukaj priorytetu', 'nieistniejąca opcja');
  assert.match(text(app.render().menu), /Brak pasujących opcji/);
  assert.equal(fieldButtons(app.render().menu).length, 4);
  button(app.render().menu, 'Filtr: Status').props.onClick();
  view = app.render();
  assert.equal(fieldButtons(view.menu).length, 4);
  assert.equal(button(view.menu, 'Filtr: Status').props['aria-pressed'], true);
  assert.equal(search(view.menu, 'Szukaj statusu').props.value, '');
  assert.deepEqual(choices(view.menu).map(text), [
    'Wszystkie statusy',
    'Do zrobienia',
    'W toku',
    'Gotowe',
  ]);
  const statusBadge = nodes(button(view.menu, 'Gotowe')).find(
    (node) => node.props?.className === 'tasks-status-badge',
  );
  assert.equal(statusBadge.props.style['--tasks-status-color'], '#8a909a');
  search(view.menu, 'Szukaj statusu', 'gotowe');
  button(app.render().menu, 'Wróć do pól filtrów').props.onClick();
  assert.equal(optionsPane(app.render().menu).props['data-space-query-show-options'], undefined);
  app.render().dropdown.props.onOpen();
  view = app.render();
  assert.equal(search(view.menu, 'Szukaj priorytetu').props.value, '');
  assert.ok(button(view.menu, 'Filtr: Status'));
  assert.deepEqual(app.navigations, []);
});

test('adding a value to each filter preserves its existing values and the scoped URL', () => {
  const path = '/workplaces/w_0123456789abcdefghijklmnop/space/produkt/';
  const existing = { work_type: 'task', assignee: 'me', status: 'new', priority: 'low' };
  const url =
    path +
    '?view=overview&q=Projekt&summary=open&sort=title_desc&other=keep&page=4&list_limit_new=40&backlog_limit_backlog=40&timeline_limit=40&' +
    new URLSearchParams(existing);
  for (const [field, label, key, value] of [
    ['Typ zgłoszenia', 'Błąd', 'work_type', 'bug'],
    ['Wykonawca', 'Żaneta Śliwa', 'assignee', '17'],
    ['Status', 'W toku', 'status', 'in_progress'],
    ['Priorytet', 'Wysoki', 'priority', 'high'],
  ]) {
    const app = harness(data({ ...existing, summary: 'open' }), url);
    assert.equal(text(button(app.render().menu, `Filtr: ${field}`)), field);
    button(app.render().menu, `Filtr: ${field}`).props.onClick();
    button(app.render().menu, label).props.onClick();
    assert.equal(app.navigations.length, 1);
    assert.equal(button(app.render().menu, label).props['aria-checked'], true);
    assert.equal(text(button(app.render().menu, `Filtr: ${field}`)), field);
    const target = new URL(app.navigations[0], 'http://localhost');
    assert.equal(target.pathname, path);
    assert.deepEqual(Object.fromEntries(target.searchParams), {
      view: 'overview',
      q: 'Projekt',
      summary: 'open',
      sort: 'title_desc',
      other: 'keep',
      ...existing,
      [key]: value,
    });
    assert.deepEqual(target.searchParams.getAll(key), [existing[key], value]);
  }
});

test('live requests accumulate multiple values across fields while earlier results are pending', async () => {
  const app = harness(
    { ...data({ status: 'in_progress' }), filter_values: { status: ['new', 'in_progress'] } },
    '/space/produkt/?view=list&status=new&status=in_progress&list_limit_new=40',
  );
  let menu = app.render().menu;
  assert.equal(button(menu, 'Do zrobienia').props['aria-checked'], true);
  assert.equal(button(menu, 'W toku').props['aria-checked'], true);
  button(menu, 'W toku').props.onClick();
  button(app.render().menu, 'Gotowe').props.onClick();
  button(app.render().menu, 'Filtr: Priorytet').props.onClick();
  button(app.render().menu, 'Wysoki').props.onClick();
  button(app.render().menu, 'Filtr: Status').props.onClick();
  menu = app.render().menu;
  assert.equal(button(menu, 'Do zrobienia').props['aria-checked'], true);
  assert.equal(button(menu, 'W toku').props['aria-checked'], false);
  assert.equal(button(menu, 'Gotowe').props['aria-checked'], true);
  const targets = app.navigations.map((href) => new URL(href, 'http://localhost'));
  assert.deepEqual(
    targets.map((target) => target.searchParams.getAll('status')),
    [['new'], ['new', 'closed'], ['new', 'closed']],
  );
  assert.equal(targets[2].searchParams.get('priority'), 'high');
  assert.equal(targets[2].searchParams.has('list_limit_new'), false);

  app.requests[0].resolve();
  await Promise.resolve();
  app.render().dropdown.props.onOpen();
  menu = app.render().menu;
  assert.equal(button(menu, 'W toku').props['aria-checked'], false);
  assert.equal(button(menu, 'Gotowe').props['aria-checked'], true);
  app.requests[2].reject(new Error('Network failed'));
  await Promise.resolve();
  menu = app.render().menu;
  assert.equal(button(menu, 'W toku').props['aria-checked'], true);
  assert.equal(button(menu, 'Gotowe').props['aria-checked'], false);
});

test('all-options clears only the chosen filter and clear-all retains search, view and sorting', () => {
  const filters = {
    work_type: 'bug',
    assignee: '17',
    status: 'closed',
    priority: 'high',
    summary: 'open',
  };
  const url =
    '/space/produkt/?view=list&q=Projekt&sort=priority_desc&page=3&' + new URLSearchParams(filters);
  const app = harness(data(filters), url);
  button(app.render().menu, 'Filtr: Status').props.onClick();
  button(app.render().menu, 'Wszystkie statusy').props.onClick();
  let target = new URL(app.navigations[0], 'http://localhost');
  assert.equal(target.searchParams.has('status'), false);
  assert.equal(target.searchParams.get('priority'), 'high');
  assert.equal(target.searchParams.get('summary'), 'open');
  assert.equal(target.searchParams.has('page'), false);
  app.render().dropdown.props.onOpen();
  button(app.render().menu, 'Wyczyść wszystkie filtry').props.onClick();
  assert.equal(app.navigations.length, 2);
  target = new URL(app.navigations[1], 'http://localhost');
  assert.deepEqual(Object.fromEntries(target.searchParams), {
    view: 'list',
    q: 'Projekt',
    sort: 'priority_desc',
  });
});

test('summary drill-down remains removable during option search without clearing the other filters', () => {
  const app = harness(
    data({ status: 'new', summary: 'open' }),
    '/space/produkt/?view=overview&status=new&summary=open&page=2',
  );
  search(app.render().menu, 'Szukaj statusu', 'nieistniejąca opcja');
  const menu = app.render().menu;
  assert.equal(fieldButtons(menu).length, 4);
  button(menu, 'Usuń filtr: Otwarte zadania').props.onClick();
  assert.equal(app.navigations[0], '/space/produkt/?view=overview&status=new');
});

test('block filtering combines with existing board filters and clear-all removes it', () => {
  const base = data({ priority: 'high', blocked: 'yes' });
  const blocked = {
    ...base,
    filter_options: {
      ...base.filter_options,
      blocked: [
        ['', 'Wszystkie zadania'],
        ['yes', 'Zablokowane'],
        ['no', 'Bez blokady'],
      ],
    },
  };
  const app = harness(blocked, '/space/produkt/?view=board&priority=high&blocked=yes');
  assert.ok(
    nodes(app.render().dropdown.props.trigger).some(
      (node) => node.props?.['aria-label'] === 'Aktywne filtry: 2',
    ),
  );
  button(app.render().menu, 'Filtr: Blokada').props.onClick();
  assert.equal(button(app.render().menu, 'Zablokowane').props['aria-checked'], true);
  button(app.render().menu, 'Bez blokady').props.onClick();
  assert.equal(button(app.render().menu, 'Zablokowane').props['aria-checked'], true);
  button(app.render().menu, 'Zablokowane').props.onClick();
  assert.deepEqual(new URL(app.navigations[0], 'http://localhost').searchParams.getAll('blocked'), [
    'yes',
    'no',
  ]);
  assert.equal(app.navigations[1], '/space/produkt/?view=board&priority=high&blocked=no');
  app.render().dropdown.props.onOpen();
  button(app.render().menu, 'Wyczyść wszystkie filtry').props.onClick();
  assert.equal(app.navigations[2], '/space/produkt/?view=board');
});

test('sorting changes the field and direction in place, keeping filters and restarting the result window', async () => {
  const app = sortHarness();
  let view = app.render();
  assert.match(view.dropdown.props.menuClass, /space-task-query space-task-sort/);
  assert.doesNotMatch(view.dropdown.props.triggerClassName, /\bis-active\b/);
  assert.equal(button(view.menu, 'Kolejność ręczna').props['aria-checked'], true);
  search(view.menu, 'Szukaj pola sortowania', 'tyt');
  view = app.render();
  assert.doesNotMatch(text(view.menu), /Kolejność ręczna/);
  button(view.menu, 'Tytuł').props.onClick();
  view = app.render();
  assert.match(view.dropdown.props.triggerClassName, /\bis-active\b/);
  const badge = nodes(view.dropdown.props.trigger).find(
    (node) => node.props?.className === 'tasks-project-query-count',
  );
  assert.equal(text(badge), '1');
  assert.equal(search(view.menu, 'Szukaj pola sortowania').props.value, 'tyt');
  assert.equal(button(view.menu, 'Tytuł').props['aria-checked'], true);
  assert.equal(button(view.menu, 'Rosnąco').props['aria-checked'], true);
  button(view.menu, 'Malejąco').props.onClick();
  const targets = app.navigations.map((href) => new URL(href, 'http://localhost'));
  assert.deepEqual(
    targets.map((target) => target.searchParams.get('sort')),
    ['title_asc', 'title_desc'],
  );
  for (const target of targets) {
    assert.equal(target.pathname, '/workplaces/przyklad/space/produkt/');
    assert.deepEqual(target.searchParams.getAll('status'), ['new', 'closed']);
    assert.equal(target.searchParams.get('q'), 'Projekt');
    assert.equal(target.searchParams.has('list_limit_new'), false);
  }
  app.requests[0].resolve();
  await Promise.resolve();
  view = app.render();
  assert.equal(button(view.menu, 'Malejąco').props['aria-checked'], true);
  assert.equal(optionsPane(view.menu).props['data-space-query-show-options'], '');
  button(view.menu, 'Wróć do pól sortowania').props.onClick();
  assert.equal(optionsPane(app.render().menu).props['data-space-query-show-options'], undefined);
  assert.equal(app.navigations.length, 2);
});

test('sorting reset removes the sort parameter and displays the default while loading', () => {
  const app = sortHarness();
  button(app.render().menu, 'Tytuł').props.onClick();
  button(app.render().menu, 'Domyślnie').props.onClick();
  const target = new URL(app.navigations[1], 'http://localhost');
  assert.equal(target.searchParams.has('sort'), false);
  assert.deepEqual(target.searchParams.getAll('status'), ['new', 'closed']);
  const view = app.render();
  assert.equal(view.dropdown.props.label, 'Sortowanie: Kolejność ręczna, rosnąco');
  assert.doesNotMatch(view.dropdown.props.triggerClassName, /\bis-active\b/);
  assert.equal(
    nodes(view.dropdown.props.trigger).some(
      (node) => node.props?.className === 'tasks-project-query-count',
    ),
    false,
  );
  assert.equal(button(view.menu, 'Kolejność ręczna').props['aria-checked'], true);
});
