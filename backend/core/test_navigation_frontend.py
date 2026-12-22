import json
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import Client, TestCase
from django.test.html import parse_html
from django.test.utils import CaptureQueriesContext
from django.urls import reverse

from dashboard.models import Dashboard, DashboardMembership, SavedTaskFilter
from documents.models import DocumentLibrary
from spaces.models import SpaceTask
from spaces.testing import make_space
from workplaces.models import SidebarFavorite, WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path


def elements(node):
    if not isinstance(node, str):
        yield node
        for child in node.children:
            yield from elements(child)


class ReactNavigationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='navigation-owner', email='nav-owner@example.test')
        cls.member = users.objects.create_user(username='navigation-member', email='nav-member@example.test')
        cls.other = users.objects.create_user(username='navigation-other', email='nav-other@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Workspace nawigacji')
        cls.personal = create_workplace_for_user(cls.member, 'Osobisty Workspace')
        cls.foreign = create_workplace_for_user(cls.other, 'Obcy Workspace')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Widoczna przestrzeń', key='NAV')
        cls.private = make_space(user=cls.owner, workplace=cls.workspace, name='Poufna przestrzeń', visibility='private', private_owner=cls.owner)
        cls.task = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Zadanie nawigacji')
        cls.hidden = SpaceTask.objects.create(space=cls.private, created_by=cls.owner, title='Poufne zadanie', assignee=cls.member)
        cls.dashboard = Dashboard.objects.create(owner=cls.owner, workplace=cls.workspace, created_by=cls.owner, name='Widoczny pulpit', visibility='workspace')
        cls.filter = SavedTaskFilter.objects.create(owner=cls.owner, workplace=cls.workspace, created_by=cls.owner, name='Widoczny filtr', visibility='workspace')
        cls.secret_dashboard = Dashboard.objects.create(owner=cls.owner, workplace=cls.workspace, created_by=cls.owner, name='Poufny pulpit', visibility='private')
        cls.secret_filter = SavedTaskFilter.objects.create(owner=cls.owner, workplace=cls.workspace, created_by=cls.owner, name='Poufny filtr', visibility='private')

    def setUp(self):
        self.client.force_login(self.member)
        self.activate(self.workspace)
        self.settings_url = scoped_workplace_app_path(self.workspace, 'settings')

    def activate(self, workplace):
        session = self.client.session
        session['active_workplace_id'] = workplace.pk
        session.save()

    def endpoint(self, kind='navigation', workplace=None):
        return scoped_workplace_app_path(workplace or self.workspace, 'api', f'v1/{kind}/')

    def nav(self, target, **kwargs):
        return self.client.get(self.endpoint(), {'url': target}, **kwargs)

    def api(self, target, body=None, client=None):
        url = self.endpoint('page') + '?' + urlencode({'url': target})
        return (client or self.client).get(url) if body is None else (client or self.client).post(url, json.dumps(body), content_type='application/json')

    def test_shell_has_single_react_owner_and_no_legacy_navigation_controllers(self):
        response = self.client.get(reverse('profile'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-react-global-panels', count=1)
        for name in ('layout', 'space-navigation', 'pulpit-navigation', 'filter-navigation', 'space-picker', 'notifications', 'global-search', 'notifications-panel', 'sticky-note'):
            self.assertNotContains(response, f'js/{name}.js')
        self.assertContains(response, self.endpoint())

    def test_navigation_requires_session_is_get_only_and_never_caches(self):
        client = Client()
        self.assertEqual(client.get(self.endpoint(), {'url': self.settings_url}).status_code, 401)
        self.assertEqual(self.client.post(self.endpoint(), {'url': self.settings_url}).status_code, 405)
        response = self.nav(self.settings_url)
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertEqual(response.json()['page']['type'], 'settings')
        self.assertTrue(response.json()['csrf_token'])

    def test_business_screens_return_data_and_shell_without_html(self):
        targets = [(reverse('profile'), 'account-profile'), (self.settings_url, 'settings'),
                   (reverse('for_you'), 'for-you'), (reverse('planner:index'), 'calendar'),
                   (reverse('spaces:index'), 'space-directory'),
                   (reverse('filters:index'), 'filter-directory'), (reverse('pulpits:index'), 'pulpit-directory'),
                   (reverse('documents:library'), 'document-directory'), (reverse('office:index'), 'document-directory'),
                   (reverse('workplaces:workplaces'), 'workspace-directory')]
        for target, kind in targets:
            with self.subTest(target=target):
                response = self.nav(target)
                self.assertEqual(response.status_code, 200)
                payload = response.json()
                self.assertEqual(payload['page']['type'], kind)
                self.assertEqual(payload['shell']['account_id'], str(self.member.pk))
                self.assertEqual(payload['shell']['workplace_id'], str(self.workspace.pk))
                self.assertNotIn('html', payload)
                self.assertNotIn('<!DOCTYPE', response.content.decode())
                self.assertTrue(payload['page']['styles'])
                initial = self.client.get(target, follow=True)
                self.assertEqual(initial.status_code, 200)
                self.assertEqual(
                    re.findall(
                        r'<link rel="stylesheet" href="([^"]+)" data-screen-stylesheet>',
                        initial.content.decode(),
                    ),
                    payload['page']['styles'],
                )
                for href in payload['page']['styles']:
                    self.assertContains(initial, href.split('?')[0], count=1)

    def test_directory_create_actions_follow_search_in_rendered_toolbar(self):
        for route, label in (
            ('spaces:index', 'Utwórz przestrzeń'),
            ('pulpits:index', 'Utwórz pulpit'),
            ('workplaces:workplaces', 'Dodaj Workspace'),
            ('filters:index', 'Nowe wyszukiwanie'),
        ):
            with self.subTest(route=route):
                response = self.client.get(reverse(route), follow=True)
                self.assertEqual(response.status_code, 200)
                document = parse_html(response.content.decode())
                page = next(el for el in elements(document) if dict(el.attributes).get('data-react-root') == 'page')
                toolbar = next(el for el in elements(page) if 'app-toolbar' in dict(el.attributes).get('class', '').split())
                slots = [child for child in toolbar.children if not isinstance(child, str)]
                search = next(el for el in slots if 'app-toolbar__search' in dict(el.attributes).get('class', '').split())
                actions = next(el for el in slots if 'data-toolbar-normal-actions' in dict(el.attributes))
                self.assertLess(slots.index(search), slots.index(actions))
                self.assertIn(label, actions)
                self.assertEqual(page.count(label), 1)

    def test_inactive_sprint_uses_one_task_toolbar_for_managers_and_observers(self):
        space = make_space(user=self.owner, workplace=self.workspace, name='Sprinty', template='scrum',
                           visibility='private', private_owner=self.owner)
        space.memberships.create(user=self.member, role='observer')
        scoped = scoped_workplace_app_path(self.workspace, 'space', f'{space.slug}/')

        def classes(element):
            return dict(element.attributes).get('class', '').split()

        for user in (self.member, self.owner):
            self.client.force_login(user)
            self.activate(self.workspace)
            for path in (f'/space/{space.slug}/', scoped):
                with self.subTest(user=user, path=path):
                    response = self.client.get(path + '?view=board')
                    self.assertEqual(response.status_code, 200)
                    document = parse_html(response.content.decode())
                    toolbar, = (el for el in elements(document) if 'work-item-toolbar' in classes(el))
                    slots = [el for el in toolbar.children if not isinstance(el, str)]
                    search, context, actions = slots[-3:]
                    self.assertIn('app-toolbar__search', classes(search))
                    self.assertIn('app-toolbar__context', classes(context))
                    self.assertIn('app-toolbar__actions', classes(actions))
                    self.assertIn('Brak aktywnego sprintu.', context)
                    self.assertEqual('Przygotuj i rozpocznij sprint' in context, user == self.owner)
                    link, = (el for el in elements(actions) if el.name == 'a' and 'Otwórz backlog' in el)
                    self.assertEqual(dict(link.attributes)['href'], scoped + '?view=backlog')
                    self.assertEqual('Utwórz zadanie' in actions, user == self.owner)
                    self.assertEqual(document.count('Otwórz backlog'), 1)

    def test_private_task_and_foreign_context_stay_inaccessible(self):
        visible = scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/tasks/{self.task.work_item.key}/')
        hidden = scoped_workplace_app_path(self.workspace, 'space', f'{self.private.slug}/tasks/{self.hidden.work_item.key}/')
        self.assertEqual(self.nav(visible).status_code, 200)
        self.assertEqual(self.nav(hidden).status_code, 404)
        self.assertEqual(self.nav(scoped_workplace_app_path(self.personal, 'spaces')).status_code, 403)
        self.membership.delete()
        self.assertEqual(self.nav(visible).status_code, 403)

    def test_scoped_navigation_survives_another_tabs_active_workspace(self):
        self.activate(self.personal)
        response = self.nav(scoped_workplace_app_path(self.workspace, 'spaces'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['shell']['workplace_id'], str(self.workspace.pk))
        self.assertIn(self.space.name, [row['name'] for row in response.json()['page']['data']['results']])

    def test_repeat_navigation_reuses_role_and_favorites_without_rewriting_session(self):
        target = scoped_workplace_app_path(self.workspace, 'spaces')
        self.assertEqual(self.nav(target).status_code, 200)
        with CaptureQueriesContext(connection) as queries:
            response = self.nav(target)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.wsgi_request.session.modified)
        self.assertFalse(response.json()['shell']['read_only'])
        role = connection.ops.quote_name(WorkplaceMembership._meta.db_table)
        favorites = connection.ops.quote_name(SidebarFavorite._meta.db_table)
        self.assertEqual(sum(q['sql'].startswith(f'SELECT {role}."role"') for q in queries), 1)
        self.assertEqual(sum(f'FROM {favorites} ' in q['sql'] for q in queries), 1)

        self.membership.role = 'guest'
        self.membership.save(update_fields=['role'])
        payload = self.nav(target).json()
        self.assertTrue(payload['shell']['read_only'])
        self.assertTrue(payload['page']['read_only'])
        self.assertTrue(all(not group['create_url'] for group in payload['shell']['collections']))

    def test_settings_link_and_screen_keep_the_open_workspace_scope(self):
        self.assertEqual(self.settings_url, f'/workplaces/{self.workspace.slug}/settings/')
        spaces_url = scoped_workplace_app_path(self.workspace, 'spaces')
        initial = self.client.get(spaces_url)
        self.assertContains(initial, f'href="{self.settings_url}" class="nav-link tasks-icon-button app-topbar__action')
        space_navigation = self.nav(spaces_url).json()
        self.assertEqual(space_navigation['shell']['settings_url'], self.settings_url)
        self.assertFalse(space_navigation['shell']['settings_active'])

        self.activate(self.personal)
        initial = self.client.get(self.settings_url)
        self.assertEqual(initial.status_code, 200)
        self.assertEqual(initial.wsgi_request.workplace, self.workspace)
        self.assertEqual(initial.context['sidebar_mode'], 'settings')

        self.activate(self.personal)
        payload = self.nav(self.settings_url).json()
        self.assertEqual(payload['page']['url'], self.settings_url)
        self.assertEqual(payload['shell']['workplace_id'], str(self.workspace.pk))
        self.assertEqual(payload['shell']['settings_url'], self.settings_url)
        self.assertEqual(payload['shell']['settings_back']['url'], spaces_url)
        self.assertTrue(payload['shell']['settings_active'])

    def test_old_settings_address_redirects_with_query_in_html_and_json(self):
        query = '?section=spaces&q=Plan+zesp%C3%B3%C5%82u&limit=40'
        legacy = reverse('settings') + query
        canonical = self.settings_url + query
        self.assertRedirects(self.client.get(legacy), canonical, fetch_redirect_response=False)
        self.assertRedirects(self.client.head(legacy), canonical, fetch_redirect_response=False)
        self.assertEqual(self.nav(legacy).json(), {'redirect': canonical})
        self.assertEqual(self.api(legacy).json(), {'redirect': canonical})

    def test_retired_settings_subpage_stays_unavailable(self):
        self.client.get(self.settings_url)
        for target in ('/settings/project-fields/', self.settings_url + 'project-fields/'):
            with self.subTest(target=target):
                self.assertEqual(self.client.get(target).status_code, 404)
                self.assertEqual(self.nav(target).status_code, 404)

    def test_settings_reject_another_workspace_in_html_and_json(self):
        target = scoped_workplace_app_path(self.foreign, 'settings')
        self.assertRedirects(
            self.client.get(target), reverse('workplaces:workplaces'), fetch_redirect_response=False,
        )
        self.assertEqual(self.nav(target).status_code, 403)
        self.assertEqual(self.api(target).status_code, 403)
        self.assertEqual(self.client.session['active_workplace_id'], self.workspace.pk)

    def test_unregistered_targets_and_external_urls_are_rejected(self):
        for target in ('https://example.test/', '//example.test/', '/\\example.test/', '/admin/', reverse('logout')):
            with self.subTest(target=target):
                self.assertIn(self.nav(target).status_code, (400, 404))

    def test_retired_modules_are_absent_from_routes_search_and_navigation(self):
        shell = self.nav(reverse('spaces:index')).json()['shell']
        favorites_url = reverse('workplaces:toggle-sidebar-favorite', args=[self.workspace.pk])
        for module, label, suffixes in (
            ('resources', 'Zasoby', ('', 'api/v1/', '1/edit/')),
            ('teams', 'Zespoły', ('', 'create/', '1/')),
        ):
            self.assertNotIn(module, shell['links'])
            self.assertEqual(self.api(favorites_url, {'item_key': module, 'favorite_action': 'add'}).status_code, 400)
            search = self.client.get(reverse('global_search'), {'q': label})
            self.assertNotContains(search, f'/{module}/')
            for prefix in ('', f'/workplaces/{self.workspace.slug}'):
                for suffix in suffixes:
                    target = f'{prefix}/{module}/{suffix}'
                    with self.subTest(target=target):
                        self.assertEqual(self.client.get(target).status_code, 404)
                        self.assertEqual(self.nav(target).status_code, 404)
                        self.assertEqual(self.api(target).status_code, 404)

    def test_sidebar_collections_and_refresh_recheck_current_acl(self):
        self.space.favorited_by.add(self.member)
        self.dashboard.favorited_by.add(self.member)
        self.filter.favorited_by.add(self.member)
        payload = self.nav(reverse('spaces:index')).json()['shell']
        text = json.dumps(payload, ensure_ascii=False)
        for name in (self.private.name, self.secret_dashboard.name, self.secret_filter.name, self.foreign.name):
            self.assertNotIn(name, text)
        self.assertCountEqual([item['name'] for item in payload['workplaces']], [self.workspace.name, self.personal.name])
        self.assertEqual(payload['collections'][1]['starred'][0]['id'], str(self.space.pk))
        self.space.visibility = 'private'; self.space.private_owner = self.owner; self.space.save()
        refreshed = self.client.get(self.endpoint('shell'), {'url': reverse('spaces:index')})
        self.assertEqual(refreshed.status_code, 200)
        self.assertNotIn(self.space.name, refreshed.content.decode())
        self.assertNotIn('page', refreshed.json())

    def test_filter_sidebar_creation_and_task_search_have_separate_targets(self):
        for target in ('/filters/', scoped_workplace_app_path(self.workspace, 'filters')):
            with self.subTest(target=target):
                collection = next(group for group in self.nav(target).json()['shell']['collections'] if group['key'] == 'filters')
                self.assertEqual(collection['create_url'], scoped_workplace_app_path(self.workspace, 'filters', 'new/'))
                self.assertEqual(collection['task_search_url'], scoped_workplace_app_path(self.workspace, 'filters', 'search/'))
                self.assertEqual(collection['search_url'], scoped_workplace_app_path(self.workspace, 'filters', 'lookup/'))
                create = self.api(collection['create_url']).json()['data']['modal']
                self.assertEqual(create['filter_settings'], 'create')
                self.assertFalse(create['form']['compact'])
                self.assertIsNone(self.api(collection['task_search_url']).json()['data']['modal'])

    def test_saved_catalogs_favorites_and_pickers_use_the_same_fixed_icons_and_colors(self):
        self.dashboard.icon = '👽'
        self.dashboard.color = '#ff6347'
        self.dashboard.save(update_fields=['icon', 'color'])
        self.filter.color = '#7799ff'
        self.filter.save(update_fields=['color'])
        for key, item, icon in (('pulpits', self.dashboard, 'layout-dashboard'), ('filters', self.filter, 'filter')):
            with self.subTest(key=key):
                item.favorited_by.add(self.member)
                payload = self.nav(reverse(f'{key}:index')).json()
                collection = next(group for group in payload['shell']['collections'] if group['key'] == key)
                picker = self.api(collection['search_url'] + '?q=Widocz').json()
                native = self.client.get(collection['directory_url'])
                self.assertContains(native, f'class="ancore-icon catalog-icon" style="--documents-icon-color: {item.color};"')
                self.assertNotContains(native, '👽')
                for rows in (payload['page']['data']['results'], collection['starred'], picker['results']):
                    row = next(row for row in rows if row['name'] == item.name)
                    self.assertEqual((row['icon'], row['color']), (icon, item.color))
                    self.assertNotIn('emoji', row)
                    self.assertNotIn('emoji_art', row)

    def test_pickers_use_typed_results_and_same_visibility_as_original_views(self):
        for name, wanted, secret in [('spaces:search', self.space.name, self.private.name), ('pulpits:search', self.dashboard.name, self.secret_dashboard.name), ('filters:lookup', self.filter.name, self.secret_filter.name)]:
            with self.subTest(name=name):
                target = reverse(name) + '?q=' + 'Widocz'
                response = self.api(target)
                self.assertEqual(response.status_code, 200)
                data = response.json()
                self.assertNotIn('html', data)
                self.assertIn(wanted, [row['name'] for row in data['results']])
                self.assertNotIn(secret, json.dumps(data, ensure_ascii=False))
                self.assertIn('html', self.client.get(target, follow=True).json())
        self.membership.delete()
        self.assertEqual(self.api(reverse('spaces:search') + '?q=Widocz').status_code, 403)

    def test_favorites_are_personal_typed_and_keep_order(self):
        target = reverse('workplaces:toggle-sidebar-favorite', args=[self.workspace.pk])
        owner_before = list(SidebarFavorite.objects.filter(user=self.owner).values_list('item_key', 'position'))
        for key in ('calendar', 'office'):
            response = self.api(target, {'item_key': key, 'favorite_action': 'add'})
            self.assertEqual(response.status_code, 200)
            self.assertNotIn('html', response.json())
        reorder = reverse('workplaces:reorder-sidebar-favorites', args=[self.workspace.pk])
        response = self.api(reorder, {'item_order': json.dumps(['office', 'calendar'])})
        self.assertEqual([item['key'] for item in response.json()['favorites']], ['office', 'calendar'])
        self.assertEqual(list(SidebarFavorite.objects.filter(user=self.owner).values_list('item_key', 'position')), owner_before)
        response = self.api(target, {'item_key': 'calendar', 'favorite_action': 'remove'})
        self.assertEqual([item['key'] for item in response.json()['favorites']], ['office'])
        self.assertEqual(self.api(target, {'item_key': 'tasks-all', 'favorite_action': 'add'}).status_code, 400)
        self.assertEqual(self.api(reorder, {'item_order': '["calendar"]'}).status_code, 400)
        self.assertEqual(list(SidebarFavorite.objects.filter(user=self.member, workplace=self.workspace).values_list('item_key', flat=True)), ['office'])

    def test_favorites_require_csrf_and_membership(self):
        client = Client(enforce_csrf_checks=True); client.force_login(self.member)
        target = reverse('workplaces:toggle-sidebar-favorite', args=[self.workspace.pk])
        self.assertEqual(self.api(target, {'item_key': 'calendar', 'favorite_action': 'add'}, client=client).status_code, 403)
        foreign = reverse('workplaces:toggle-sidebar-favorite', args=[self.foreign.pk])
        self.assertEqual(self.api(foreign, {'item_key': 'calendar', 'favorite_action': 'add'}).status_code, 404)

    def test_refresh_can_update_sidebar_from_filters_without_loading_page(self):
        response = self.client.get(self.endpoint('shell'), {'url': scoped_workplace_app_path(self.workspace, 'filters', query_string='q=test')})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['account_id'], str(self.member.pk))
        self.assertNotIn('page', response.json())

    def test_csrf_token_from_navigation_authorizes_the_following_mutation(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.member)
        response = client.get(self.endpoint(), {'url': reverse('spaces:index')})
        self.assertEqual(response.status_code, 200)
        target = reverse('workplaces:toggle-sidebar-favorite', args=[self.workspace.pk])
        response = client.post(self.endpoint('page') + '?' + urlencode({'url': target}),
                               json.dumps({'item_key': 'calendar', 'favorite_action': 'add'}),
                               content_type='application/json', HTTP_X_CSRFTOKEN=response.json()['csrf_token'])
        self.assertEqual(response.status_code, 200)
        self.assertTrue(SidebarFavorite.objects.filter(user=self.member, workplace=self.workspace, item_key='calendar').exists())

    def test_management_modes_and_editor_links_match_server_context(self):
        self.client.force_login(self.owner)
        self.activate(self.workspace)
        for target, category in [(reverse('workplaces:workplaces'), 'workspace'), (self.settings_url, 'all')]:
            with self.subTest(target=target):
                response = self.nav(target)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['shell']['mode'], 'settings')
                self.assertEqual(response.json()['shell']['settings_category'], category)
                self.assertEqual(response.json()['shell']['workplaces_url'], reverse('workplaces:workplaces'))
                if category == 'all':
                    self.assertEqual(response.json()['page']['data']['workspaces_url'], reverse('workplaces:workplaces'))
        response = self.nav(reverse('pulpits:edit', args=[self.dashboard.slug]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['shell']['mode'], 'pulpit-settings')
        self.assertEqual(response.json()['shell']['settings_category'], 'pulpits')
        self.assertTrue(response.json()['page']['data']['settings_tabs'])
        self.assertEqual(response.json()['shell']['pulpit_settings']['tab'], 'settings')

    def test_native_settings_actions_follow_the_fields_and_keep_module_inputs(self):
        self.client.force_login(self.owner)
        self.activate(self.workspace)
        drive = DocumentLibrary.objects.create(owner=self.owner, workplace=self.workspace, name='Dysk zespołu')
        for target, fields in [
            (reverse('workplaces:workplaces') + f'?workspace={self.workspace.pk}&tab=main',
             ('modules_submitted', 'workplace_photo', 'banner_choice', 'banner_file', 'banner_x', 'banner_y', 'banner_zoom')),
            (self.settings_url + f'?section=spaces&space={self.space.slug}',
             ('key', 'drive_key', 'avatar_photo', 'kind', 'template', 'management', 'configuration',
              'banner_choice', 'banner_file', 'banner_x', 'banner_y', 'banner_zoom')),
            (self.settings_url + f'?section=drives&drive={drive.pk}', ('key', 'visibility', 'color')),
            (self.settings_url + f'?section=pulpits&pulpit={self.dashboard.slug}',
             ('key', 'color', 'data_scope', 'refresh_interval', 'scope_spaces', 'scope_filter',
              'banner_choice', 'banner_file', 'banner_x', 'banner_y', 'banner_zoom')),
            (self.settings_url + f'?section=filters&filter={self.filter.pk}',
             ('key', 'color', 'query', 'revision', 'settings_form')),
        ]:
            with self.subTest(target=target):
                response = self.client.get(target)
                self.assertEqual(response.status_code, 200)
                self.assertContains(response, 'app-settings-title__name', count=1)
                self.assertContains(response, 'app-settings-actions', count=1)
                document = parse_html(response.content.decode())
                form, = (el for el in elements(document) if el.name == 'form' and 'Dane podstawowe' in el)
                body, actions = form.children[-2:]
                self.assertIn('app-settings-body', dict(body.attributes)['class'].split())
                self.assertIn('app-settings-actions', dict(actions.attributes)['class'].split())
                self.assertIn('Anuluj', actions)
                self.assertIn('Zapisz', actions)
                controls = [dict(el.attributes).get('name') for el in elements(form)
                            if el.name in ('input', 'textarea', 'select')]
                if 'color' in fields:
                    self.assertNotIn('icon', controls)
                    color, = (dict(el.attributes) for el in elements(form)
                              if el.name == 'input' and dict(el.attributes).get('name') == 'color')
                    self.assertEqual(color['type'], 'color')
                if 'banner_file' in fields:
                    self.assertEqual(dict(form.attributes)['enctype'], 'multipart/form-data')
                    self.assertIn('Zmień baner', body)
                    self.assertContains(response, '1600 × 220 px')
                    self.assertLess(controls.index('banner_file'), controls.index('banner_choice'))
                    headings = [el.children[0] for el in elements(body) if el.name == 'h2']
                    self.assertEqual(headings[:2], ['Baner', 'Dane podstawowe'])
                else:
                    for field in ('banner_choice', 'banner_file', 'banner_x', 'banner_y', 'banner_zoom'):
                        self.assertNotIn(field, controls)
                for field in ('csrfmiddlewaretoken', 'name', 'description', *fields):
                    self.assertEqual(controls.count(field), 1, field)

    def test_native_read_only_settings_only_offer_return(self):
        for target in [
            reverse('workplaces:workplaces') + f'?workspace={self.workspace.pk}&tab=main',
            self.settings_url + f'?section=spaces&space={self.space.slug}',
        ]:
            with self.subTest(target=target):
                response = self.client.get(target)
                self.assertEqual(response.status_code, 200)
                document = parse_html(response.content.decode())
                actions, = (el for el in elements(document)
                            if 'app-settings-actions' in dict(el.attributes).get('class', '').split())
                self.assertIn('Wróć', actions)
                self.assertNotIn('Zapisz', actions)
                self.assertFalse(any(el.name == 'button' for el in elements(actions)))

    def test_workspace_banner_follows_home_scope_and_read_only_settings(self):
        self.workspace.banner_preset = 'summit'
        self.workspace.banner_x, self.workspace.banner_y, self.workspace.banner_zoom = 12, 86, 2.25
        self.workspace.save()
        for target in (reverse('for_you'), scoped_workplace_app_path(self.workspace, 'for-you')):
            with self.subTest(target=target):
                data = self.nav(target).json()['page']['data']
                self.assertEqual(data['workspace_name'], self.workspace.name)
                self.assertEqual(data['banner_preset'], 'summit')
                self.assertEqual(data['banner_url'], self.workspace.banner_url)
                self.assertEqual(data['banner_crop'], self.workspace.banner_crop)
                response = self.client.get(target, follow=True)
                self.assertContains(response, 'data-banner="summit"')
                self.assertContains(response, 'object-position: 12.0% 86.0%; transform: scale(2.25)')

        self.activate(self.personal)
        settings = reverse('workplaces:workplaces') + f'?workspace={self.workspace.pk}&tab=main'
        response = self.client.get(settings)
        self.assertContains(response, 'alt="Baner Workspace"')
        self.assertNotContains(response, 'Zmień baner')
        self.assertNotContains(response, 'name="banner_file"')
        team = response.context['frontend_bootstrap']['data']['team']
        self.assertIsNone(team['form'])
        self.assertEqual(team['banner_url'], self.workspace.banner_url)
        self.assertEqual(team['banner_crop'], self.workspace.banner_crop)
        home = self.client.get(scoped_workplace_app_path(self.personal, 'for-you'))
        self.assertContains(home, 'data-banner="station"')
        self.assertContains(home, 'object-position: 50.0% 50.0%; transform: scale(1.0); transform-origin: 50.0% 50.0%')
        self.assertEqual(home.context['frontend_bootstrap']['data']['banner_crop'], self.personal.banner_crop)

    def test_workspace_settings_navigation_preserves_context_and_filters_links_by_role(self):
        self.client.force_login(self.owner)
        self.activate(self.workspace)
        target = reverse('workplaces:workplaces') + f'?workspace={self.workspace.pk}&tab=main'
        payload = self.nav(target).json()
        self.assertEqual(payload['page']['type'], 'workspace-directory')
        self.assertEqual(payload['page']['title'], 'Ustawienia Workspace · ' + self.workspace.name)
        self.assertTrue(payload['page']['data']['edit_open'])
        self.assertEqual(payload['shell']['mode'], 'workspace-settings')
        self.assertEqual(payload['shell']['workspace_settings']['tab'], 'main')
        self.assertEqual(set(payload['shell']['workspace_settings']['links']), {'main', 'members', 'links'})
        self.assertEqual(payload['shell']['workplace_id'], str(self.workspace.pk))
        self.client.force_login(self.member)
        payload = self.nav(target).json()
        self.assertEqual(payload['shell']['mode'], 'workspace-settings')
        self.assertEqual(set(payload['shell']['workspace_settings']['links']), {'main', 'members'})
        self.assertFalse(payload['page']['data']['team']['can_manage'])
        self.assertIsNone(payload['page']['data']['team']['form'])
        self.assertEqual(payload['page']['data']['team']['update_url'], '')

    def test_spaces_settings_category_has_its_own_navigation_and_opens_existing_settings(self):
        response = self.nav(self.settings_url + '?section=spaces')
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload['shell']['mode'], 'settings')
        self.assertEqual(payload['shell']['settings_category'], 'spaces')
        self.assertEqual(payload['page']['type'], 'settings')
        self.assertEqual(payload['page']['title'], 'Przestrzenie')
        self.assertEqual(payload['page']['data']['category'], 'spaces')
        self.assertEqual([row['name'] for row in payload['page']['data']['spaces']], [self.space.name])
        target = payload['page']['data']['spaces'][0]['url']
        self.assertEqual(target, self.settings_url + f'?section=spaces&space={self.space.slug}')
        detail = self.nav(target).json()
        self.assertEqual(detail['shell']['mode'], 'space-settings')
        self.assertEqual(detail['shell']['settings_back']['url'], self.settings_url + '?section=spaces')
        self.assertEqual(detail['shell']['space_settings']['tab'], 'main')
        general = self.nav(self.settings_url).json()
        self.assertEqual(general['shell']['settings_category'], 'all')
        self.assertEqual(general['page']['data']['spaces'], [])
        self.assertEqual(general['page']['data']['category'], 'all')

    def test_pulpits_settings_category_lists_only_manageable_dashboards_in_workspace(self):
        personal = Dashboard.objects.create(owner=self.owner, workplace=self.workspace, created_by=self.member, name='Mój pulpit')
        shared = Dashboard.objects.create(owner=self.owner, workplace=self.workspace, created_by=self.owner, name='Udostępniony pulpit', visibility='selected')
        DashboardMembership.objects.create(dashboard=shared, user=self.member, role='admin')
        Dashboard.objects.create(owner=self.member, workplace=self.personal, created_by=self.member, name='Pulpit innego Workspace')
        directory = self.settings_url + '?section=pulpits'

        payload = self.nav(directory).json()
        self.assertEqual(payload['shell']['settings_category'], 'pulpits')
        self.assertEqual(payload['page']['type'], 'pulpit-directory')
        self.assertEqual([row['id'] for row in payload['page']['data']['results']], [personal.id, shared.id])
        self.assertEqual([row['key'] for row in payload['page']['data']['results']], [personal.key, shared.key])
        target = payload['page']['data']['results'][0]['url']
        self.assertEqual(target, directory + f'&pulpit={personal.slug}')
        native_directory = self.client.get(directory)
        self.assertContains(native_directory, 'data-settings-category="pulpits" aria-current="page"')
        self.assertContains(native_directory, 'data-column="key" role="columnheader">KLUCZ')
        self.assertContains(native_directory, f'data-column="key" role="cell" title="{personal.key}">{personal.key}</span>')
        self.assertNotContains(self.client.get(scoped_workplace_app_path(self.workspace, 'dashboards')), 'data-column="key"')

        detail = self.nav(target + '&tab=access').json()
        self.assertEqual(detail['shell']['mode'], 'pulpit-settings')
        self.assertEqual(detail['shell']['settings_back']['url'], directory)
        self.assertEqual(detail['shell']['pulpit_settings']['tab'], 'access')
        filtered = self.nav(directory + '&visibility=selected&limit=40').json()['page']['data']
        self.assertEqual([row['id'] for row in filtered['results']], [shared.id])
        filtered_detail = self.nav(filtered['results'][0]['url']).json()
        self.assertEqual(filtered_detail['shell']['settings_back']['url'], directory + '&visibility=selected&limit=40')
        self.assertEqual(self.nav(directory + f'&pulpit={self.dashboard.slug}').status_code, 403)
        self.assertEqual(self.nav(directory + f'&pulpit={self.secret_dashboard.slug}').status_code, 404)

        self.workspace.disabled_modules = ['dashboards']
        self.workspace.save(update_fields=['disabled_modules'])
        self.assertNotContains(self.client.get(self.settings_url), 'data-settings-category="pulpits"')
        self.assertEqual(self.nav(directory).status_code, 404)
        self.assertEqual(self.nav(target).status_code, 404)

    def test_filter_settings_directory_changes_page_without_losing_category_or_query(self):
        filters = [
            SavedTaskFilter.objects.create(
                owner=self.owner, workplace=self.workspace, created_by=self.member, name=f'Plan {index:02}',
            )
            for index in range(51)
        ]
        directory = self.settings_url + '?section=filters&q=Plan'
        data = self.nav(directory).json()['page']['data']
        self.assertEqual([row['id'] for row in data['results']], [item.pk for item in filters[:50]])
        next_url = data['pagination']['next']
        self.assertEqual(parse_qs(urlsplit(next_url).query), {'section': ['filters'], 'q': ['Plan'], 'page': ['2']})
        expanded = self.nav(next_url).json()['page']['data']
        self.assertEqual([row['id'] for row in expanded['results']], [item.pk for item in filters[50:]])
        self.assertEqual(expanded['pagination']['next'], '')

    def test_filter_settings_category_lists_only_manageable_filters_in_workspace(self):
        personal = SavedTaskFilter.objects.create(owner=self.owner, workplace=self.workspace,
                                                  created_by=self.member, name='Mój filtr')
        shared = SavedTaskFilter.objects.create(owner=self.owner, workplace=self.workspace,
                                                created_by=self.owner, name='Udostępniony filtr', visibility='selected')
        shared.memberships.create(user=self.member, role='admin')
        foreign = SavedTaskFilter.objects.create(owner=self.member, workplace=self.personal,
                                                 created_by=self.member, name='Filtr innego Workspace')
        directory = self.settings_url + '?section=filters'
        self.assertContains(self.client.get(self.settings_url), f'href="{directory}"')
        native = self.client.get(directory)
        self.assertContains(native, 'data-settings-category="filters" aria-current="page"')
        self.assertContains(native, 'role="columnheader" data-column="key">KLUCZ')
        for item in (personal, shared):
            self.assertContains(native, f'role="cell" data-column="key" title="{item.key}">{item.key}</span>')
        catalog = scoped_workplace_app_path(self.workspace, 'filters')
        self.assertNotContains(self.client.get(catalog), 'role="columnheader" data-column="key"')

        payload = self.nav(directory).json()
        self.assertEqual((payload['shell']['mode'], payload['shell']['settings_category']), ('settings', 'filters'))
        self.assertEqual(payload['page']['type'], 'filter-directory')
        data = payload['page']['data']
        self.assertTrue(data['settings_directory'])
        self.assertEqual([row['id'] for row in data['results']], [personal.pk, shared.pk])
        self.assertEqual([row['key'] for row in data['results']], [personal.key, shared.key])

        filtered = directory + '&' + urlencode({'q': 'Udostępniony', 'limit': 40})
        rows = self.nav(filtered).json()['page']['data']['results']
        self.assertEqual([row['id'] for row in rows], [shared.pk])
        target = rows[0]['edit_url']
        self.assertTrue(target.startswith(directory + f'&filter={shared.pk}'))
        self.assertIn('limit=40', target)
        detail = self.nav(target).json()
        self.assertEqual(detail['page']['type'], 'filter-settings')
        self.assertEqual(detail['shell']['mode'], 'filter-settings')
        self.assertEqual(detail['shell']['settings_category'], 'filters')
        self.assertEqual(detail['shell']['settings_back']['url'], filtered)
        sidebar = detail['shell']['filter_settings']
        self.assertEqual(sidebar['tab'], 'main')
        self.assertEqual([link['key'] for link in sidebar['links']], ['main', 'members', 'links'])
        for link in sidebar['links'][1:]:
            with self.subTest(tab=link['key']):
                path = reverse('workplaces:resource-sharing', args=[self.workspace.slug, 'filters', shared.pk, link['key']])
                self.assertEqual(urlsplit(link['url']).path, path)
                self.assertTrue(link['external'])
                page = self.nav(link['url']).json()['page']
                self.assertEqual(page['type'], 'resource-sharing')
                self.assertEqual(page['data']['tab'], link['key'])
                self.assertEqual(self.client.get(link['url']).context['sharing_tab'], link['key'])

        result_url = scoped_workplace_app_path(self.workspace, 'filters', f'{personal.pk}/')
        personal.favorited_by.add(self.member)
        result_page = self.nav(result_url).json()
        result = result_page['page']['data']['saved_filter']
        self.assertTrue(result['edit_url'].startswith(directory + f'&filter={personal.pk}'))
        collection = next(group for group in result_page['shell']['collections'] if group['key'] == 'filters')
        self.assertEqual(collection['starred'][0]['actions'][0]['url'], result['edit_url'])
        for item, status in [(self.filter, 403), (self.secret_filter, 404), (foreign, 404)]:
            with self.subTest(filter_id=item.pk):
                restricted = directory + f'&filter={item.pk}'
                self.assertEqual(self.nav(restricted).status_code, status)
                self.assertEqual(self.client.get(restricted).status_code, status)
        self.assertEqual(self.nav(directory + '&filter=niepoprawny').status_code, 404)

        self.membership.role = WorkplaceMembership.Role.GUEST
        self.membership.save(update_fields=['role'])
        self.assertEqual(self.nav(directory).json()['page']['data']['results'], [])
        self.assertEqual(self.nav(directory + f'&filter={personal.pk}').status_code, 403)

        self.workspace.disabled_modules = ['filters']
        self.workspace.save(update_fields=['disabled_modules'])
        self.assertNotContains(self.client.get(self.settings_url), 'data-settings-category="filters"')
        self.assertEqual(self.nav(directory).status_code, 404)
        self.assertEqual(self.nav(target).status_code, 404)
