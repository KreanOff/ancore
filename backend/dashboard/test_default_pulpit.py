import json

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import Client, TestCase

from core.shell import stylesheet_url
from spaces.models import SpaceTask
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path, workplace_settings_url
from workplaces.navigation import sidebar_favorite_is_active
from .models import Dashboard, DashboardGadget


class DefaultPulpitTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='default-owner', email='default-owner@example.test')
        cls.member = get_user_model().objects.create_user(username='default-member', email='default-member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Pulpit domyślny')
        cls.other = create_workplace_for_user(cls.owner, 'Drugi Workspace')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)

    def setUp(self):
        self.login(self.owner)

    def login(self, user, workspace=None, client=None):
        client = client or self.client
        client.force_login(user)
        session = client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = (workspace or self.workspace).pk
        session.save()

    def url(self, suffix='', workspace=None):
        return scoped_workplace_app_path(workspace or self.workspace, 'dashboards', suffix)

    def default(self):
        return self.client.get('/').context['dashboard']

    def assert_default_navigation(self, response, available):
        # The Workspace name in the For you banner can match the dashboard title.
        default_url = self.url('default/')
        brand_url = scoped_workplace_app_path(self.workspace, 'for-you')
        self.assertContains(response, f'<a class="app-topbar__brand" href="{brand_url}" '
                            'aria-label="Ancore"></a>', count=1, html=True)
        self.assertEqual(response.context['global_panels']['shell']['default_pulpit_url'],
                         default_url if available else '')
        if available:
            self.assertContains(response, 'data-sidebar-source-item="dashboard"', count=1)
        else:
            self.assertNotContains(response, 'data-sidebar-source-item="dashboard"')
            self.assertNotContains(response, f'href="{default_url}"')

    def test_home_and_plain_scoped_default_reuse_saved_dashboard(self):
        ordinary = Dashboard.objects.create(owner=self.owner, created_by=self.owner, workplace=self.workspace,
                                            name='Pulpit domyślny')
        dashboard = self.default()
        gadget = dashboard.gadgets.get()
        self.assertEqual((dashboard.owner, dashboard.created_by, dashboard.workplace),
                         (self.owner, self.owner, self.workspace))
        self.assertEqual((dashboard.visibility, gadget.kind), ('private', 'progress'))
        self.assertNotEqual(ordinary.pk, dashboard.pk)
        for path in ['/', '/dashboards/default/', self.url('default/')]:
            response = self.client.get(path, follow=True, HTTP_X_REQUESTED_WITH='XMLHttpRequest')
            self.assertEqual(response.context['dashboard'].pk, dashboard.pk)
            self.assertEqual(response['Cache-Control'], 'no-store')
            self.assertContains(response, 'Edytuj pulpit')
            self.assertNotContains(response, 'data-pulpit-drag')
            self.assertTrue(response.context['default_dashboard_is_current'])
            self.assertTrue(sidebar_favorite_is_active('dashboard', response.wsgi_request))
            self.assertFalse(sidebar_favorite_is_active('pulpits', response.wsgi_request))
            self.assertEqual(response.context['default_dashboard_url'], self.url('default/'))
            self.assert_default_navigation(response, available=True)
        self.assertEqual(Dashboard.objects.filter(is_default=True, created_by=self.owner, workplace=self.workspace).count(), 1)
        self.assertEqual(Dashboard.objects.filter(is_default=True, created_by=self.owner, workplace=self.other).count(), 1)
        self.assertEqual(dashboard.gadgets.count(), 1)

    def test_native_pulpit_menu_connects_to_its_trigger_and_loads_styles(self):
        dashboard = self.default()
        panel_id = f'pulpit-actions-{dashboard.pk}'
        stylesheet = stylesheet_url('components/pulpits.css')
        for path in ('/', '/dashboards/default/', self.url('default/'), self.url(f'{dashboard.slug}/')):
            with self.subTest(path=path):
                response = self.client.get(path, follow=True)
                self.assertContains(response, f'popovertarget="{panel_id}"', count=1)
                self.assertContains(response, f'id="{panel_id}" class="tasks-section-menu documents-item-menu pulpit-actions-menu" '
                                    'popover="auto"', count=1)
                self.assertContains(response, f'<link rel="stylesheet" href="{stylesheet}" data-screen-stylesheet>',
                                    count=1, html=True)

    def test_default_is_personal_and_workspace_scoped(self):
        owner_dashboard = self.default()
        self.login(self.member)
        for_you = scoped_workplace_app_path(self.workspace, 'for-you')
        self.assert_default_navigation(self.client.get(for_you), available=True)
        self.assertFalse(Dashboard.objects.filter(created_by=self.member, is_default=True).exists())
        member_dashboard = self.default()
        self.assertEqual(member_dashboard.owner, self.owner)
        self.assertEqual(member_dashboard.created_by, self.member)
        self.assertNotEqual(member_dashboard.pk, owner_dashboard.pk)
        self.assertEqual(self.client.get(self.url(f'{owner_dashboard.slug}/gadgets/')).status_code, 404)
        self.login(self.owner, self.other)
        other_dashboard = self.default()
        self.assertEqual(other_dashboard.workplace, self.other)
        self.assertNotEqual(other_dashboard.pk, owner_dashboard.pk)
        self.assertEqual(self.client.post(self.url(f'{owner_dashboard.pk}/arrange/', self.other),
                                         '{}', content_type='application/json').status_code, 404)
        self.assertEqual(self.client.get(self.url('default/')).context['dashboard'].pk, owner_dashboard.pk)

    def test_brand_uses_for_you_when_dashboards_are_disabled(self):
        self.workspace.disabled_modules = ['dashboards']
        self.workspace.save(update_fields=['disabled_modules'])
        for_you = scoped_workplace_app_path(self.workspace, 'for-you')
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/navigation/')
        # The owner already has a default dashboard. The member has yet to open one.
        for user in (self.owner, self.member):
            self.login(user)
            for path in ('/for-you/', for_you):
                with self.subTest(user=user, path=path):
                    response = self.client.get(path, follow=True)
                    self.assert_default_navigation(response, available=False)
                    shell = self.client.get(api, {'url': path}).json()['shell']
                    self.assertEqual(shell['default_pulpit_url'], '')
                    self.assertEqual(shell['links']['for-you']['url'], for_you)
                    self.assertNotIn('pulpits', shell['links'])

    def test_common_editor_saves_layout_gadgets_filters_and_empty_state(self):
        dashboard = self.default()
        for prefix in ['/dashboards/', self.url()]:
            root = f'{prefix}{dashboard.slug}/'
            response = self.client.get(root + 'gadgets/')
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.context['editing_gadgets'])
            self.assertEqual([entry['label'] for entry in response.context['pulpit_editor_navigation']],
                         ['Gadżety i układ', 'Ustawienia', 'Udostępnienia'])
            dashboard.refresh_from_db()
            response = self.client.post(root + 'gadgets/quick-add/', json.dumps({
                'kind': 'progress', 'revision': dashboard.revision,
            }), content_type='application/json')
            self.assertEqual(response.status_code, 200)
            added = DashboardGadget.objects.get(pk=response.json()['gadget_id'])
            self.assertEqual(self.client.post(root + f'gadgets/{added.pk}/edit/', {
                'kind': 'progress', 'title': 'Moje zadania', 'assignee': 'me',
            }).status_code, 302)
            for layout in Dashboard.Layout.values:
                dashboard.refresh_from_db()
                count = 1 if layout == 'single' else 3 if layout == 'three' else 2
                columns = [list(dashboard.gadgets.values_list('pk', flat=True))] + [[] for _ in range(count - 1)]
                response = self.client.post(root + 'arrange/', json.dumps({
                    'layout': layout, 'revision': dashboard.revision, 'columns': columns,
                }), content_type='application/json')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self.default().layout, layout)
            for gadget in dashboard.gadgets.all():
                self.assertEqual(self.client.post(root + f'gadgets/{gadget.pk}/delete/').status_code, 302)
            for _ in range(2):
                response = self.client.get('/')
                self.assertContains(response, 'Ten pulpit jest pusty.')
                self.assertFalse(response.context['dashboard'].gadgets.exists())

    def test_settings_access_catalog_and_navigation_use_same_default(self):
        dashboard = self.default()
        self.assertEqual(self.client.post(self.url(f'{dashboard.slug}/edit/'), {
            'name': 'Mój start', 'description': 'Osobisty układ',
        }).url, self.url(f'{dashboard.slug}/edit/'))
        self.assertEqual(self.client.post(self.url(f'{dashboard.slug}/access/'), {
            'visibility': 'selected', 'shared_with': [self.member.pk],
        }).url, self.url(f'{dashboard.slug}/access/'))
        self.assertContains(self.client.get('/'), 'Mój start')
        dashboard.favorited_by.add(self.owner)
        self.client.get(self.url(f'{dashboard.slug}/'))
        response = self.client.get(self.url('manage/'), follow=True)
        self.assertIn(dashboard.pk, [row.pk for row in response.context['page']])
        self.assertNotIn(dashboard.pk, [row.pk for row in response.context['navigation_starred_dashboards']])
        self.assertNotIn(dashboard.pk, [row.pk for row in response.context['navigation_recent_dashboards']])
        self.login(self.member)
        shared = self.client.get(self.url(f'{dashboard.slug}/'))
        self.assertEqual(shared.status_code, 200)
        self.assertNotContains(shared, 'Edytuj pulpit')
        self.assertFalse(shared.context['default_dashboard_is_current'])
        self.assertEqual(self.client.get(self.url(f'{dashboard.slug}/gadgets/')).status_code, 403)
        self.assertNotEqual(self.default().pk, dashboard.pk)
        self.login(self.owner)
        self.client.post(self.url(f'{dashboard.slug}/access/'), {'visibility': 'private'})
        self.login(self.member)
        self.assertEqual(self.client.get(self.url(f'{dashboard.slug}/')).status_code, 404)

    def test_default_filters_data_for_viewer_without_granting_access(self):
        public = make_space(user=self.owner, workplace=self.workspace, name='Wspólne')
        SpaceTask.objects.create(space=public, created_by=self.owner, title='Wspólne zadanie')
        project = make_space(user=self.owner, workplace=self.workspace, name='Prywatne',
                                             visibility='private', private_owner=self.owner)
        SpaceTask.objects.create(space=project, created_by=self.owner, title='Ukryte',
                            assignee=self.member)
        self.login(self.member)
        response = self.client.get('/')
        self.assertEqual(response.context['columns'][0][0]['count'], 1)
        self.assertEqual(response.context['columns'][0][0]['closed_count'], 0)
        self.assertNotContains(response, 'Prywatne')
        self.assertNotContains(response, 'Ukryte')

    def test_native_default_delete_opens_confirmation_and_cancel_leaves_dashboard(self):
        dashboard = self.default()
        confirmation_url = self.url(f'{dashboard.slug}/delete/confirm/')
        delete_url = self.url(f'{dashboard.slug}/delete/')
        cancel_url = self.url('default/')
        response = self.client.get('/')
        self.assertContains(response, f'href="{confirmation_url}"')
        self.assertNotContains(response, f'action="{delete_url}"')

        secure = Client(enforce_csrf_checks=True)
        self.login(self.owner, client=secure)
        for path in (confirmation_url, f'/dashboards/{dashboard.slug}/delete/confirm/'):
            with self.subTest(path=path):
                confirmation = secure.get(path, follow=True)
                self.assertContains(confirmation, f'„{dashboard.name}”')
                self.assertContains(confirmation, f'action="{delete_url}"')
                self.assertContains(confirmation, f'<a href="{cancel_url}" class="btn btn-secondary app-action-pill">Anuluj</a>', html=True)
                self.assertEqual(secure.get(confirmation.context['return_url']).context['dashboard'].pk, dashboard.pk)

        self.assertEqual(secure.post(delete_url).status_code, 403)
        self.assertTrue(Dashboard.objects.filter(pk=dashboard.pk).exists())
        csrf = secure.cookies[settings.CSRF_COOKIE_NAME].value
        self.assertRedirects(secure.post(delete_url, {'csrfmiddlewaretoken': csrf}), self.url())
        self.assertFalse(Dashboard.objects.filter(pk=dashboard.pk).exists())

    def test_guest_default_omits_delete_action_and_rejects_confirmation_and_deletion(self):
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(
            role=WorkplaceMembership.Role.GUEST,
        )
        self.login(self.member)
        response = self.client.get(self.url('default/'))
        dashboard = response.context['dashboard']
        self.assertEqual(dashboard.created_by, self.member)
        for path in ('/dashboards/default/', self.url('default/')):
            with self.subTest(path=path):
                native = self.client.get(path, follow=True)
                self.assertContains(native, 'data-pulpit-refresh')
                self.assertNotContains(native, 'Edytuj pulpit')
                self.assertNotContains(native, '<span>Ustawienia</span>')
                self.assertNotContains(native, 'Usuń pulpit')
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        page = self.client.get(api, {'url': self.url('default/')}).json()
        self.assertFalse(page['data']['dashboard']['editable'])
        self.assertFalse(page['data']['dashboard']['manageable'])
        self.assertFalse(page['data']['dashboard']['deletable'])
        self.assertFalse(page['data']['dashboard']['delete_url'])

        confirmation_path = f'{dashboard.slug}/delete/confirm/'
        delete_path = f'{dashboard.slug}/delete/'
        for prefix in ('/dashboards/', self.url()):
            with self.subTest(prefix=prefix):
                self.assertEqual(self.client.get(prefix + confirmation_path, follow=True).status_code, 403)
                self.assertEqual(self.client.post(prefix + delete_path).status_code, 403)
                self.assertEqual(self.client.post(api + f'?url={prefix}{delete_path}').status_code, 403)
        self.assertTrue(Dashboard.objects.filter(pk=dashboard.pk).exists())

    def test_only_creator_can_delete_default_and_it_is_not_recreated(self):
        dashboard = self.default()
        gadget_pk = dashboard.gadgets.get().pk
        self.assertContains(self.client.get('/'), 'Usuń pulpit')
        dashboard.visibility = Dashboard.Visibility.WORKSPACE
        dashboard.save(update_fields=['visibility'])

        self.login(self.member)
        member_dashboard = self.default()
        for prefix in ['/dashboards/', self.url()]:
            self.assertEqual(self.client.get(f'{prefix}{dashboard.slug}/delete/confirm/', follow=True).status_code, 403)
            for management in ['', 'manage/']:
                path = f'{prefix}{management}{dashboard.slug}/delete/'
                with self.subTest(path=path):
                    self.assertEqual(self.client.post(path).status_code, 403)
        self.assertTrue(Dashboard.objects.filter(pk=dashboard.pk).exists())

        self.login(self.owner)
        self.assertRedirects(self.client.post(self.url(f'manage/{dashboard.slug}/delete/')), self.url())
        self.assertFalse(DashboardGadget.objects.filter(pk=gadget_pk).exists())
        self.assertEqual(self.client.get(self.url(f'{dashboard.slug}/')).status_code, 404)

        fresh_client = Client()
        self.login(self.owner, client=fresh_client)
        for_you = scoped_workplace_app_path(self.workspace, 'for-you')
        for path in ['/', '/dashboards/default/', self.url('default/')]:
            with self.subTest(path=path):
                response = fresh_client.get(path, follow=True)
                self.assertRedirects(response, for_you)
                self.assert_default_navigation(response, available=False)
        settings = fresh_client.get(workplace_settings_url(self.workspace, 'section=pulpits'))
        self.assertContains(settings, 'Brak pulpitów, którymi możesz zarządzać.')
        self.assertFalse(Dashboard.objects.filter(workplace=self.workspace, created_by=self.owner, is_default=True).exists())

        self.login(self.member)
        self.assertEqual(self.default().pk, member_dashboard.pk)
        self.login(self.owner, self.other)
        self.assertEqual(self.default().workplace, self.other)

    def test_unique_constraint_protects_default_initialization(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Dashboard.objects.create(owner=self.owner, created_by=self.owner, workplace=self.workspace,
                                     name='Drugi domyślny', is_default=True)

    def test_login_get_only_csrf_and_revoked_workspace_membership(self):
        dashboard = self.default()
        secure = Client(enforce_csrf_checks=True)
        self.login(self.owner, client=secure)
        self.assertEqual(secure.post(self.url(f'{dashboard.slug}/arrange/'), '{}',
                                     content_type='application/json').status_code, 403)
        self.assertEqual(self.client.post(self.url('default/')).status_code, 405)
        self.client.logout()
        self.assertEqual(self.client.get(self.url('default/')).status_code, 302)
        self.login(self.member)
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).delete()
        self.assertEqual(self.client.get(self.url('default/')).url, '/workplaces/')
