import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import ts from 'typescript';

process.env.TZ = 'Europe/Warsaw';
const bundle = await build({
  entryPoints: [new URL('../src/calendar/CalendarPage.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const require = createRequire(import.meta.url);
const colors = ['red', '#8B25C7', 'blue', 'green', '#123abc', 'amber'];
const expectedColors = ['#e04f63', '#8b25c7', '#4f7edb', '#43a36a', '#123abc', '#d79a35'];
const events = colors.map((color, index) => ({
  id: index + 1,
  title: `Wydarzenie ${index + 1}`,
  description: '',
  start: `2026-11-13T${index === 0 ? '00' : String(8 + index).padStart(2, '0')}:00:00+01:00`,
  end: `2026-11-13T${index === 0 ? '23:59' : String(9 + index).padStart(2, '0') + ':00'}:00+01:00`,
  all_day: index === 0,
  color,
  source: 'events',
}));
const feed = [
  ...events,
  ...[12, 14].map((day) => ({
    ...events[1],
    id: day,
    title: `Inny dzień ${day}`,
    start: `2026-11-${day}T09:00:00+01:00`,
    end: `2026-11-${day}T10:00:00+01:00`,
  })),
];

function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  if (!element.props) return [];
  return [element, ...Object.values(element.props).flatMap(nodes)];
}
function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  return typeof element === 'object' ? text(element.props?.children) : String(element);
}
const classNodes = (tree, name) =>
  nodes(tree).filter((node) => (node.props.className || '').split(' ').includes(name));
const button = (tree, label) =>
  nodes(tree).find((node) => node.type === 'button' && text(node) === label);
const editor = (tree) => nodes(tree).find((node) => node.type?.name === 'EventEditor');

function harness(readOnly = false, initialEvents = feed) {
  const slots = [];
  let cursor = 0;
  const react = {
    ...require('react'),
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) {
        const value = typeof initial === 'function' ? initial() : initial;
        // Seed the event-feed boundary; all view/filter/editor handlers remain real.
        slots[index] = Array.isArray(value) ? initialEvents : value;
      }
      return [
        slots[index],
        (next) => (slots[index] = typeof next === 'function' ? next(slots[index]) : next),
      ];
    },
    useRef(initial) {
      const index = cursor++;
      return (slots[index] ||= { current: initial });
    },
    useMemo: (calculate) => calculate(),
    useEffect() {},
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) => (name === 'react' ? react : require(name)),
    Date,
    window: {},
  });
  return {
    render() {
      cursor = 0;
      return module.exports.default({
        csrfToken: 'token',
        initial: {
          api_url: '/api/',
          read_only: readOnly,
          data: {
            config: {
              initialYear: 2026,
              initialMonth: 11,
              initialDay: 1,
              urls: { events: '/calendar/events/' },
            },
          },
        },
      });
    },
  };
}

function tabStop(tree, className) {
  const targets = classNodes(tree, className).filter(
    (node) => !node.props.disabled && node.props.tabIndex !== -1,
  );
  assert.equal(targets.length, 1, `one active ${className}`);
  return targets[0];
}

function move(app, from, key, destination) {
  let prevented = false;
  from.props.onKeyDown({
    key,
    target: from,
    currentTarget: from,
    preventDefault: () => (prevented = true),
  });
  assert.ok(prevented);
  const next = tabStop(app.render(), destination);
  let focused = false;
  next.ref({ focus: () => (focused = true) });
  assert.ok(focused, 'the new active control receives focus after rendering');
  return next;
}

for (const view of ['Tydzień', 'Dzień']) {
  test(`${view}: arrow navigation crosses the period boundary and preserves the creation time`, () => {
    const app = harness();
    button(app.render(), view).props.onClick();
    const tree = app.render();
    const scroll = classNodes(tree, 'calendar-time-scroll')[0];
    const area = { dataset: {}, querySelector: () => ({ offsetHeight: 60 }) };
    scroll.ref(area);
    assert.equal(area.scrollTop, 480);
    area.scrollTop = 90;
    scroll.ref(area);
    assert.equal(area.scrollTop, 90, 'rerendering preserves manual scrolling');
    const heading = tabStop(tree, 'calendar-week-day-head');
    const allDay = move(app, heading, 'ArrowDown', 'calendar-allday-add');
    const hour = move(app, allDay, 'ArrowDown', 'calendar-time-slot');
    assert.match(hour.props['aria-label'], /1 listopada, 8:00/);
    const tomorrow = move(app, hour, 'ArrowRight', 'calendar-time-slot');
    assert.match(tomorrow.props['aria-label'], /2 listopada, 8:00/);
    const next = move(app, tomorrow, 'ArrowDown', 'calendar-time-slot');
    assert.match(next.props['aria-label'], /2 listopada, 9:00/);
    next.props.onClick();
    const date = editor(app.render()).props.date;
    assert.equal(date.getDate(), 2);
    assert.equal(date.getHours(), 9);
  });
}

test('year navigation has one date and one month stop and crosses December into January', () => {
  const app = harness(true);
  button(app.render(), 'Rok').props.onClick();
  const november = tabStop(app.render(), 'calendar-year-month-title');
  const december = move(app, november, 'ArrowRight', 'calendar-year-month-title');
  assert.equal(text(december), 'grudzień');
  const first = tabStop(app.render(), 'calendar-year-day');
  const january = move(app, first, 'PageDown', 'calendar-year-day');
  assert.equal(text(classNodes(app.render(), 'calendar-period-label')[0]), '2027');
  assert.match(january.props['aria-label'], /1 stycznia/);
  const previous = move(app, january, 'ArrowLeft', 'calendar-year-day');
  assert.match(previous.props['aria-label'], /31 grudnia/);
  const week = move(app, previous, 'ArrowUp', 'calendar-year-day');
  assert.match(week.props['aria-label'], /24 grudnia/);
  week.props.onClick();
  const tree = app.render();
  assert.equal(button(tree, 'Dzień').props['aria-pressed'], true);
  assert.ok(classNodes(tree, 'calendar-time-slot').every((node) => node.props.disabled));
  assert.match(text(tabStop(tree, 'calendar-week-day-head')), /24/);
});

for (const readOnly of [false, true]) {
  test(`compact month lists every entry on the selected day, read_only=${readOnly}`, () => {
    const app = harness(readOnly);
    const cell = nodes(app.render()).find(
      (node) => node.props['data-calendar-date'] === '2026-11-13',
    );
    assert.equal(classNodes(cell, 'calendar-day-markers')[0].props.children.length, 3);
    cell.props.onClick();
    const tree = app.render();
    const list = classNodes(tree, 'calendar-selected-day')[0];
    assert.match(text(list), /13 listopada/);
    assert.equal(classNodes(list, 'calendar-event').length, 6);
    assert.doesNotMatch(text(list), /Inny dzień/);
    assert.equal(classNodes(list, 'tasks-icon-button')[0].props.disabled, readOnly);
    const selected = tabStop(tree, 'calendar-day');
    move(app, selected, 'ArrowRight', 'calendar-day');
    const next = classNodes(app.render(), 'calendar-selected-day')[0];
    assert.match(text(next), /Inny dzień 14/);
    classNodes(next, 'calendar-event')[0].props.onClick({ stopPropagation() {} });
    assert.equal(editor(app.render()).props.event.id, 14);
  });
}

test('deadlines and short meetings use compact time labels with the complete accessible title', () => {
  const start = '2026-11-01T09:00:00+01:00';
  const app = harness(false, [
    { ...events[1], start, end: start, title: 'PRO-7 · Wysyłka oferty', source: 'tasks' },
    { ...events[2], start, end: '2026-11-01T09:15:00+01:00' },
    { ...events[3], start, end: '2026-11-01T10:00:00+01:00' },
  ]);
  button(app.render(), 'Dzień').props.onClick();
  const tree = app.render();
  assert.equal(classNodes(tree, 'calendar-time-event').length, 3);
  const compact = classNodes(tree, 'calendar-time-event--compact');
  assert.equal(compact.length, 2);
  const deadline = compact.find((node) => node.props.title.includes('PRO-7'));
  assert.match(deadline.props['aria-label'], /PRO-7 · Wysyłka oferty.*09:00/);
  assert.equal(text(classNodes(deadline, 'calendar-event-key')[0]), 'PRO-7 · ');
});

test('calendar views leave the shared sidebar to the shell without a second agenda or portal', () => {
  const app = harness();
  let tree = app.render();
  for (const view of ['Miesiąc', 'Tydzień', 'Dzień', 'Rok']) {
    button(tree, view).props.onClick();
    tree = app.render();
    assert.equal(
      nodes(tree).filter((node) =>
        ['RightSidebarContent', 'TodaySidebar'].includes(node.type?.name),
      ).length,
      0,
    );
    assert.equal(classNodes(tree, 'calendar-sidebar').length, 0);
    assert.equal(classNodes(tree, 'today-sidebar').length, 0);
    assert.doesNotMatch(text(tree), /Plan dnia|Cały okres|Dodaj w tym dniu/);
    assert.equal(classNodes(tree, 'calendar-main').length, 1);
  }
});

for (const readOnly of [false, true]) {
  test(`month overflow reveals all events in the correct day, read_only=${readOnly}`, () => {
    const app = harness(readOnly);
    let tree = app.render();
    const cell = nodes(tree).find((node) => node.props['data-calendar-date'] === '2026-11-13');
    assert.equal(classNodes(cell, 'calendar-event').length, 3);
    const more = button(cell, '+3 więcej');
    assert.ok(more);
    assert.ok(!more.props.disabled, 'reading additional events remains available to guests');
    let stopped = false;
    more.props.onClick({ stopPropagation: () => (stopped = true) });
    tree = app.render();
    assert.equal(stopped, true);
    assert.equal(button(tree, 'Dzień').props['aria-pressed'], true);
    assert.equal(classNodes(tree, 'calendar-view--day').length, 1);
    assert.match(text(classNodes(tree, 'calendar-week-day-head')[0]), /13/);
    const visible = classNodes(tree, 'calendar-event');
    assert.equal(visible.length, 6);
    assert.doesNotMatch(text(tree), /Inny dzień/);
    for (const [index, event] of events.entries()) {
      const rendered = visible.find(
        (node) => text(classNodes(node, 'calendar-event-title')[0]) === event.title,
      );
      assert.ok(rendered, `${event.title} remains visible after expansion`);
      assert.equal(rendered.props.style['--calendar-event-color'], expectedColors[index]);
    }
    assert.equal(classNodes(tree, 'calendar-event-more').length, 0);
    assert.equal(editor(tree), undefined, 'overflow switches views without opening an editor');
  });

  test(`header and cell creation preserve permissions, read_only=${readOnly}`, () => {
    const app = harness(readOnly);
    let tree = app.render();
    const header = button(tree, 'Nowe wydarzenie');
    assert.equal(header.props.disabled, readOnly);
    header.props.onClick();
    tree = app.render();
    if (readOnly) assert.equal(editor(tree), undefined);
    else {
      assert.equal(editor(tree).props.event, null);
      assert.equal(editor(tree).props.date.getDate(), 1);
      editor(tree).props.onClose();
      tree = app.render();
    }
    const cell = nodes(tree).find((node) => node.props['data-calendar-date'] === '2026-11-13');
    const add = classNodes(cell, 'calendar-day-add')[0];
    assert.equal(add.props.disabled, readOnly);
    add.props.onClick({ stopPropagation() {} });
    tree = app.render();
    if (readOnly) assert.equal(editor(tree), undefined);
    else {
      assert.equal(editor(tree).props.event, null);
      assert.equal(editor(tree).props.date.getDate(), 13);
      assert.equal(editor(tree).props.date.getMonth(), 10);
      assert.equal(editor(tree).props.date.getHours(), 9);
    }
  });
}

test('fallback month overflow opens the chosen day without touching sidebar DOM', async () => {
  const source = ts.createSourceFile(
    'calendar.js',
    await readFile(new URL('../../../static/js/calendar.js', import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const functions = [];
  function visit(node) {
    if (
      ts.isFunctionDeclaration(node) &&
      ['appendEventsToCell', 'setView'].includes(node.name?.text)
    )
      functions.push(node.getText());
    ts.forEachChild(node, visit);
  }
  visit(source);
  const chosenDay = new Date(2026, 10, 13);
  const children = [],
    views = [],
    fetches = [];
  const scope = {
    document: {
      createElement: () => ({
        handlers: {},
        addEventListener(name, callback) {
          this.handlers[name] = callback;
        },
      }),
      querySelectorAll: () => [],
      querySelector: () => assert.fail('overflow must not access sidebar DOM'),
    },
    MAX_EVENTS_PER_CELL: 3,
    createEventButton: (event) => ({ event }),
    cloneDate: (date) => new Date(date),
    selectedDate: new Date(2026, 10, 1),
    anchorDate: new Date(2026, 10, 1),
    currentView: 'month',
    viewContainers: { month: {}, day: {} },
    scrollTimeGrid: false,
    renderCurrentView: () => views.push(scope.currentView),
    fetchEvents: () => fetches.push(new Date(scope.anchorDate)),
  };
  vm.runInNewContext(functions.join('\n'), scope);
  scope.appendEventsToCell({ appendChild: (child) => children.push(child) }, events, 3, chosenDay);
  assert.equal(children.length, 4);
  assert.equal(children[3].textContent, '+3 więcej');
  children[3].handlers.click({ stopPropagation() {} });
  assert.equal(scope.currentView, 'day');
  assert.equal(scope.selectedDate.getTime(), chosenDay.getTime());
  assert.equal(scope.anchorDate.getTime(), chosenDay.getTime());
  assert.equal(scope.scrollTimeGrid, true);
  assert.deepEqual(views, ['day']);
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].getTime(), chosenDay.getTime());
});
