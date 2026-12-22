import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

// Exercise AccessEditor's actual callbacks, effects and requests without mounting shared layers.
const bundle = await build({
  entryPoints: [new URL('../src/shared/AccessEditor.tsx', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  write: false,
});
const require = createRequire(import.meta.url);

function member(user_id, role, can_change = role !== 'owner') {
  return {
    id: role === 'owner' ? 'owner' : user_id,
    user_id,
    role,
    role_label: role,
    name: `Osoba ${user_id}`,
    email: `osoba${user_id}@example.test`,
    avatar: {},
    created_at: '2026-10-18T12:00:00Z',
    can_change,
  };
}
function fixture(overrides = {}) {
  return {
    name: 'Pulpit testowy',
    visibility: 'private',
    revision: 7,
    is_owner: true,
    can_manage: true,
    can_change_visibility: true,
    members: [member(1, 'owner'), member(2, 'admin'), member(3, 'member'), member(4, 'observer')],
    share_form: {
      fields: [
        {
          name: 'role',
          type: 'select',
          value: 'member',
          attrs: {},
          errors: [],
          choices: [
            { value: 'admin', label: 'Administrator' },
            { value: 'member', label: 'Członek' },
            { value: 'observer', label: 'Obserwator' },
          ],
        },
      ],
      errors: [],
    },
    ...overrides,
  };
}
const candidate = { id: 5, name: 'Anna', email: 'anna@example.test', avatar: {} };
function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  // Render the actual stateless wrappers so controls remain exercised through their real slots.
  if (
    typeof element.type === 'function' &&
    ['Toolbar', 'ToolbarContents', 'ToolbarSelectionActions'].includes(element.type.name)
  )
    return [element, ...nodes(element.type(element.props))];
  if (element.type?.name === 'MemberDirectory') {
    const { controls, actions, selectionActions } = element.props;
    return [element, ...nodes([controls, actions, selectionActions])];
  }
  return [element, ...nodes(element.props?.children)];
}
function text(element) {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(text).join('');
  if (typeof element !== 'object') return String(element);
  return text(element.props?.children);
}
function button(tree, label) {
  const result = nodes(tree).find((node) => node.type === 'button' && text(node).trim() === label);
  assert.ok(result, `Missing button: ${label}`);
  return result;
}
function table(tree) {
  const result = nodes(tree).find((node) => node.props?.members && node.props?.onSelect);
  assert.ok(result, 'Missing members table');
  return result;
}
function dialog(tree) {
  const result = nodes(tree).find((node) => node.props?.onCommit);
  assert.ok(result, 'Missing sharing dialog');
  return result;
}
function confirmation(tree, title) {
  const result = nodes(tree).find((node) => node.props?.title === title);
  assert.ok(result, `Missing confirmation: ${title}`);
  return result;
}
function visibility(tree) {
  const result = nodes(tree).find((node) => node.props?.label?.startsWith('Widoczność:'));
  assert.ok(result, 'Missing visibility picker');
  return result;
}
function snapshot(tree) {
  return JSON.parse(JSON.stringify(table(tree).props.members));
}
function harness(initial = fixture(), options = {}) {
  const hooks = [];
  const requests = [];
  const saved = [];
  const pendingStates = [];
  let cursor = 0;
  let changed = false;
  let effects = [];
  function useState(initial) {
    const index = cursor++;
    if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
    return [
      hooks[index],
      (next) => {
        const value = typeof next === 'function' ? next(hooks[index]) : next;
        if (!Object.is(value, hooks[index])) {
          hooks[index] = value;
          changed = true;
        }
      },
    ];
  }
  function useEffect(callback, dependencies) {
    const index = cursor++;
    const previous = hooks[index];
    if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) {
      effects.push(() => {
        previous?.cleanup?.();
        hooks[index] = { dependencies, cleanup: callback() };
      });
    }
  }
  const app = {
    requests,
    saved,
    pendingStates,
    result: initial,
    failure: null,
    status: 200,
    gate: null,
  };
  const module = { exports: {} };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module,
    exports: module.exports,
    require: (name) =>
      name === 'react'
        ? {
            ...require(name),
            useState,
            useRef: (initial) => useState(() => ({ current: initial }))[0],
            useEffect,
          }
        : require(name),
    AbortController,
    AbortSignal,
    FormData,
    URL,
    Error,
    location: { origin: 'https://ancore.test' },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      if (app.gate) await app.gate;
      if (app.failure) throw app.failure;
      return {
        ok: app.status < 400,
        status: app.status,
        headers: { get: () => 'application/json' },
        json: async () => app.result,
      };
    },
  });
  let props = {
    team: initial,
    api: '/workplaces/test/api/v1/page/',
    url: '/workplaces/test/dashboards/test/team/',
    csrfToken: 'token',
    settingsDirty: false,
    blocked: false,
    onSaved: (result) => {
      saved.push(result);
      props = { ...props, team: result };
    },
    onPendingChange: (pending) => {
      pendingStates.push(pending);
    },
    ...options,
  };
  app.render = (updates = {}) => {
    props = { ...props, ...updates };
    let tree;
    let renders = 0;
    do {
      assert.ok(++renders < 20, 'Effects should settle without a render loop');
      cursor = 0;
      changed = false;
      effects = [];
      tree = module.exports.default(props);
      effects.forEach((callback) => callback());
    } while (changed);
    return tree;
  };
  app.select = (...ids) => {
    table(app.render()).props.onSelect(new Set(ids));
    return app.render();
  };
  app.edit = (...ids) => {
    button(app.select(...ids), 'Edytuj').props.onClick();
    return dialog(app.render());
  };
  app.share = () => {
    button(app.render(), 'Udostępnij').props.onClick();
    return dialog(app.render());
  };
  app.remove = (...ids) => {
    button(app.select(...ids), 'Usuń').props.onClick();
    return app.render();
  };
  app.visibility = (value) => {
    const menu = visibility(app.render()).props.children(() => {});
    button(
      menu,
      value === 'private' ? 'Prywatna — wybrane osoby' : 'Publiczna — cały Workspace',
    ).props.onClick();
    return app.render();
  };
  app.settle = async () => {
    await new Promise((resolve) => setImmediate(resolve));
    return app.render();
  };
  return app;
}

test('pulpit access toolbar omits Save and Cancel in both selection states', () => {
  const app = harness();
  for (const tree of [app.render(), app.select(3)]) {
    const { controls, actions, selectionActions } = table(tree).props;
    const toolbarButtons = nodes([controls, actions, selectionActions]).filter(
      (node) => node.type === 'button',
    );
    assert.deepEqual(toolbarButtons.map((node) => text(node).trim()).sort(), [
      'Edytuj',
      'Udostępnij',
      'Usuń',
    ]);
  }
});

test('pulpit role and sharing dialogs write immediately with the current revision', async () => {
  const initial = fixture({ visibility: 'selected' });
  const app = harness(initial);
  const roleDialog = app.edit(3);
  assert.equal(app.requests.length, 0);
  assert.deepEqual(snapshot(app.render()), initial.members);

  app.result = fixture({
    visibility: 'selected',
    revision: 8,
    members: [member(1, 'owner'), member(2, 'admin'), member(3, 'observer'), member(4, 'observer')],
  });
  await roleDialog.props.onCommit({ people: roleDialog.props.people, role: 'observer' });
  assert.equal(app.requests.length, 1);
  const request = app.requests[0];
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['X-CSRFToken'], 'token');
  assert.equal(
    new URL(request.url, 'https://ancore.test').searchParams.get('url'),
    '/workplaces/test/dashboards/test/team/',
  );
  assert.equal(request.body.get('action'), 'save');
  assert.equal(request.body.get('revision'), '7');
  assert.equal(request.body.get('visibility'), 'private');
  assert.deepEqual(JSON.parse(request.body.get('members')), [
    { user_id: 2, role: 'admin' },
    { user_id: 3, role: 'observer' },
    { user_id: 4, role: 'observer' },
  ]);
  assert.deepEqual(snapshot(app.render()), app.result.members);

  const shareDialog = app.share();
  app.result = fixture({
    visibility: 'selected',
    revision: 9,
    members: [...app.result.members, member(5, 'member')],
  });
  await shareDialog.props.onCommit({ person: candidate, role: 'member' });
  assert.equal(app.requests.length, 2);
  assert.equal(app.requests[1].body.get('revision'), '8');
  assert.deepEqual(JSON.parse(app.requests[1].body.get('members')).at(-1), {
    user_id: 5,
    role: 'member',
  });
  assert.equal(app.saved.length, 2);
  assert.deepEqual(snapshot(app.render()), app.result.members);
});

test('pulpit visibility and removal can be cancelled without writing or changing the table', async () => {
  const initial = fixture();
  const app = harness(initial);
  let tree = app.visibility('workspace');
  assert.equal(visibility(tree).props.label, 'Widoczność: Prywatna');
  button(confirmation(tree, 'Zmień widoczność'), 'Anuluj').props.onClick();
  tree = await app.settle();
  assert.equal(visibility(tree).props.label, 'Widoczność: Prywatna');

  tree = app.remove(3, 4);
  assert.deepEqual(snapshot(tree), initial.members);
  button(confirmation(tree, 'Odbierz dostęp'), 'Anuluj').props.onClick();
  tree = await app.settle();
  assert.deepEqual(snapshot(tree), initial.members);
  assert.equal(app.requests.length, 0);
  assert.equal(app.saved.length, 0);
});

test('pulpit removal errors keep committed rows and the same operation can be retried', async () => {
  const initial = fixture();
  const app = harness(initial);
  const title = 'Odbierz dostęp';
  let tree = app.remove(3, 4);
  app.failure = new Error('POST 503');
  await button(confirmation(tree, title), title).props.onClick();
  tree = app.render();
  assert.match(text(confirmation(tree, title)), /POST 503/);
  assert.deepEqual(snapshot(tree), initial.members);
  assert.equal(app.saved.length, 0);
  assert.equal(app.pendingStates.at(-1), false);

  app.failure = null;
  app.result = fixture({ revision: 8, members: initial.members.slice(0, 2) });
  await button(confirmation(tree, title), title).props.onClick();
  assert.equal(app.requests.length, 2);
  assert.deepEqual([...app.requests[1].body], [...app.requests[0].body]);
  assert.deepEqual(JSON.parse(app.requests[1].body.get('members')), [
    { user_id: 2, role: 'admin' },
  ]);
  assert.deepEqual(snapshot(app.render()), app.result.members);
});

test('pulpit sharing retry after an error includes only the newly chosen recipient', async () => {
  const initial = fixture();
  const app = harness(initial);
  let sharing = app.share();
  app.failure = new Error('POST 503');
  await assert.rejects(sharing.props.onCommit({ person: candidate, role: 'member' }), /POST 503/);
  assert.deepEqual(snapshot(app.render()), initial.members);

  app.failure = null;
  const replacement = { ...candidate, id: 6, email: 'nowa@example.test' };
  app.result = fixture({ revision: 8, members: [...initial.members, member(6, 'observer')] });
  sharing = dialog(app.render());
  await sharing.props.onCommit({ person: replacement, role: 'observer' });
  const rows = JSON.parse(app.requests[1].body.get('members'));
  assert.equal(
    rows.some((row) => row.user_id === 5),
    false,
  );
  assert.deepEqual(
    rows.find((row) => row.user_id === 6),
    { user_id: 6, role: 'observer' },
  );
});

test('duplicate confirmation sends one request and the table updates after the response', async () => {
  const initial = fixture();
  const app = harness(initial);
  let release;
  app.gate = new Promise((resolve) => (release = resolve));
  app.result = fixture({ revision: 8, members: initial.members.slice(0, 3) });
  const title = 'Odbierz dostęp';
  const submit = button(confirmation(app.remove(4), title), title).props.onClick;
  const first = submit();
  const duplicate = submit();
  const tree = app.render();
  assert.equal(app.requests.length, 1);
  assert.equal(button(tree, 'Udostępnij').props.disabled, true);
  assert.equal(table(tree).props.busy, true);
  assert.equal(visibility(tree).props.disabled, true);
  assert.deepEqual(snapshot(tree), initial.members);
  assert.equal(app.pendingStates.at(-1), true);

  release();
  await Promise.all([first, duplicate]);
  assert.equal(app.saved.length, 1);
  assert.deepEqual(snapshot(app.render()), app.result.members);
  assert.equal(app.pendingStates.at(-1), false);
});

test('pulpit public visibility sends no individual grants and prevents changes to inherited members', async () => {
  const app = harness();
  const title = 'Zmień widoczność';
  const tree = app.visibility('workspace');
  assert.equal(app.requests.length, 0);
  app.result = fixture({
    visibility: 'workspace',
    revision: 8,
    members: [member(1, 'owner'), member(2, 'observer', false), member(3, 'observer', false)],
  });
  await button(confirmation(tree, title), title).props.onClick();
  assert.equal(app.requests[0].body.get('visibility'), 'workspace');
  assert.deepEqual(JSON.parse(app.requests[0].body.get('members')), []);
  const publicTree = app.select('owner', 2, 3);
  assert.equal(visibility(publicTree).props.label, 'Widoczność: Publiczna');
  assert.equal(button(publicTree, 'Edytuj').props.disabled, true);
  assert.equal(button(publicTree, 'Usuń').props.disabled, true);
  assert.equal(button(publicTree, 'Udostępnij').props.disabled, true);
});

test('owner-only selection cannot mutate access and an administrator edits only editable people', async () => {
  const initial = fixture({
    is_owner: false,
    can_change_visibility: false,
    members: [
      member(1, 'owner'),
      member(2, 'admin', false),
      member(3, 'member'),
      member(4, 'observer'),
    ],
  });
  const app = harness(initial);
  const tree = app.select('owner', 2);
  assert.equal(visibility(tree).props.disabled, true);
  assert.equal(button(tree, 'Edytuj').props.disabled, true);
  assert.equal(button(tree, 'Usuń').props.disabled, true);

  const sharing = app.edit('owner', 2, 3);
  assert.deepEqual(
    Array.from(sharing.props.people, (row) => row.user_id),
    [3],
  );
  app.result = { ...initial, revision: 8 };
  await sharing.props.onCommit({ people: sharing.props.people, role: 'observer' });
  assert.deepEqual(JSON.parse(app.requests[0].body.get('members')), [
    { user_id: 2, role: 'admin' },
    { user_id: 3, role: 'observer' },
    { user_id: 4, role: 'observer' },
  ]);
});

test('a sharing revision conflict blocks additional writes until current access is reloaded', async () => {
  const initial = fixture();
  const app = harness(initial);
  let sharing = app.edit(3);
  app.status = 409;
  app.result = { error: 'Dostęp zmienił się' };
  await assert.rejects(sharing.props.onCommit({ people: sharing.props.people, role: 'observer' }));
  const tree = app.render();
  assert.deepEqual(snapshot(tree), initial.members);
  sharing = dialog(tree);
  assert.equal(sharing.props.commitBlocked, true);
  assert.equal(app.requests.length, 1);

  app.status = 503;
  app.result = { error: 'Nie udało się odczytać dostępu' };
  sharing.props.onClose();
  const failedRefresh = await app.settle();
  assert.equal(
    nodes(failedRefresh).some((node) => node.props?.onCommit),
    false,
  );
  assert.deepEqual(
    app.requests.map((request) => request.method),
    ['POST', 'GET'],
  );
  assert.match(text(failedRefresh), /Nie udało się odczytać dostępu/);
  assert.deepEqual(snapshot(failedRefresh), initial.members);
  assert.equal(button(failedRefresh, 'Udostępnij').props.disabled, true);

  app.status = 200;
  app.result = fixture({ revision: 9, members: [member(1, 'owner'), member(4, 'admin')] });
  await button(failedRefresh, 'Wczytaj aktualny dostęp').props.onClick();
  const refreshed = app.render();
  assert.deepEqual(
    app.requests.map((request) => request.method),
    ['POST', 'GET', 'GET'],
  );
  assert.deepEqual(snapshot(refreshed), app.result.members);
  assert.equal(button(refreshed, 'Udostępnij').props.disabled, false);
});

test('read-only visibility during unsaved settings still allows a role change with the latest revision', async () => {
  const initial = fixture();
  const app = harness(initial);
  const updated = { ...initial, name: 'Nowa nazwa', revision: 8 };
  const tree = app.render({ settingsDirty: true, team: updated });
  assert.equal(visibility(tree).props.disabled, true);
  const hint = (view) =>
    nodes(view).find((node) => node.type?.name === 'MemberDirectory').props.context;
  assert.match(hint(tree), /Zapisz zmiany w „Ustawieniach”/);
  const sharing = app.edit(3);
  app.result = { ...updated, revision: 9 };
  await sharing.props.onCommit({ people: sharing.props.people, role: 'observer' });
  assert.equal(app.requests[0].body.get('revision'), '8');
  const clean = app.render({ settingsDirty: false });
  assert.equal(visibility(clean).props.disabled, false);
  assert.equal(hint(clean), null);
});

test('space visibility uses its own public token and preserves the complete string revision', async () => {
  const revision = '2026-10-31T09:13:24.123456+00:00';
  const app = harness(fixture({ name: 'Przestrzeń testowa', revision }), {
    directory: true,
    publicVisibility: 'public',
    url: '/workplaces/test/space/test/members/',
  });
  const title = 'Zmień widoczność';
  const tree = app.visibility('public');
  assert.equal(app.requests.length, 0);
  app.result = fixture({ visibility: 'public', revision: '2026-10-31T09:13:25.123456+00:00' });
  await button(confirmation(tree, title), title).props.onClick();
  const request = app.requests[0];
  assert.equal(request.body.get('revision'), revision);
  assert.equal(request.body.get('visibility'), 'public');
  assert.deepEqual(JSON.parse(request.body.get('members')), []);
  assert.equal(
    new URL(request.url, 'https://ancore.test').searchParams.get('url'),
    '/workplaces/test/space/test/members/',
  );
});

test('making a public space private adopts the server owner without copying inherited access', async () => {
  const initial = fixture({
    visibility: 'public',
    revision: 'a'.repeat(64),
    is_owner: false,
    members: [member(1, 'owner'), member(2, 'member', false), member(9, 'admin', false)],
    private_owner: member(9, 'owner'),
  });
  const app = harness(initial, { directory: true, publicVisibility: 'public' });
  const inherited = snapshot(app.render());
  const title = 'Zmień widoczność';
  const tree = app.visibility('private');
  assert.deepEqual(snapshot(tree), inherited);
  assert.equal(visibility(tree).props.label, 'Widoczność: Publiczna');
  assert.equal(app.requests.length, 0);

  app.result = fixture({ revision: 'b'.repeat(64), members: [member(9, 'owner')] });
  await button(confirmation(tree, title), title).props.onClick();
  assert.equal(app.requests[0].body.get('revision'), initial.revision);
  assert.equal(app.requests[0].body.get('visibility'), 'private');
  assert.deepEqual(JSON.parse(app.requests[0].body.get('members')), []);
  assert.deepEqual(snapshot(app.render()), app.result.members);
});
