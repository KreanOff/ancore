"""Workspace dashboard settings retain their scoped access and native fallback."""
from html.parser import HTMLParser
from urllib.parse import urlencode

from django.test import TestCase
from django.utils.html import escape

from workplaces.models import ResourceInviteLink, WorkplaceMembership
from workplaces.services import scoped_workplace_app_path, workplace_settings_url
from workplaces.sharing import sharing_url
from .models import Dashboard
from .test_pulpit_sharing import PulpitSharingFixture


class SidebarParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.visible_navigation = []
        self.active_settings = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'nav' and 'data-sidebar-navigation' in attrs and 'hidden' not in attrs:
            self.visible_navigation.append(attrs['data-sidebar-navigation'])
        if tag == 'a' and attrs.get('aria-current') == 'page' and 'data-pulpit-settings-tab' in attrs:
            self.active_settings.append(attrs['data-pulpit-settings-tab'])


class PulpitSettingsPageTests(PulpitSharingFixture, TestCase):
    def settings_url(self, section=None, dashboard=None, **filters):
        params = {'section': 'pulpits'}
        if section:
            params['pulpit'] = (dashboard or self.dashboard).slug
        if section == 'access':
            params['tab'] = section
        return workplace_settings_url(self.workspace, urlencode(params | filters))

    def navigation(self, target, scoped=True):
        endpoint = self.api(scoped).replace('/page/', '/navigation/')
        return self.client.get(endpoint, {'url': target}, follow=True)

    def test_settings_directory_delete_returns_to_filtered_list(self):
        for use_api in (False, True):
            with self.subTest(use_api=use_api):
                dashboard = Dashboard.objects.create(owner=self.owner, workplace=self.workspace,
                    created_by=self.creator, name='Pulpit & plan', visibility='private')
                target = self.settings_url(q=dashboard.name, visibility='private', limit=40)
                directory = self.client.get(target)
                row, = self.navigation(target).json()['page']['data']['results']
                self.assertEqual(row['id'], dashboard.pk)
                self.assertContains(directory, f'data-settings-directory-delete-url="{escape(row["delete_url"])}"')
                if use_api:
                    endpoint = self.api() + '?' + urlencode({'url': row['delete_url']})
                    response = self.client.post(endpoint)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()['redirect'], target)
                    self.assertIn(self.url('', dashboard=dashboard), response.json()['invalidated_return_paths'])
                else:
                    self.assertRedirects(self.client.post(row['delete_url']), target)
                self.assertFalse(Dashboard.objects.filter(pk=dashboard.pk).exists())

    def test_settings_directory_allows_only_creator_to_delete(self):
        self.dashboard.memberships.create(user=self.recipient, role='admin')
        personal = Dashboard.objects.create(owner=self.owner, workplace=self.workspace,
            created_by=self.recipient, name='Pulpit domyślny', visibility='private', is_default=True)
        self.login(self.recipient)
        target = self.settings_url(q='Pulpit')
        directory = self.client.get(target)
        rows = {row['id']: row for row in self.navigation(target).json()['page']['data']['results']}
        self.assertEqual(set(rows), {self.dashboard.pk, personal.pk})
        self.assertTrue(all(row['manageable'] for row in rows.values()))
        self.assertTrue(rows[personal.pk]['deletable'])
        self.assertFalse(rows[self.dashboard.pk]['deletable'])
        self.assertEqual(directory.content.decode().count('data-settings-directory-edit-url='), 2)
        delete_url = escape(rows[personal.pk]['delete_url'])
        self.assertContains(directory, f'data-settings-directory-delete-url="{delete_url}"', count=1)

        response = self.client.post(self.url('delete/') + '?return_to=settings')
        self.assertEqual(response.status_code, 403)
        self.assertTrue(Dashboard.objects.filter(pk=self.dashboard.pk).exists())
        plain_delete = self.url('delete/', scoped=False, dashboard=personal) + '?return_to=settings&q=Pulpit'
        self.assertRedirects(self.client.post(plain_delete), target)
        self.assertFalse(Dashboard.objects.filter(pk=personal.pk).exists())

    def test_native_settings_and_sharing_are_pages_with_the_matching_sidebar(self):
        for scoped in (False, True):
            for suffix, section in [('edit/', 'settings'), ('access/', 'access')]:
                with self.subTest(scoped=scoped, suffix=suffix):
                    response = self.client.get(self.url(suffix, scoped))
                    self.assertEqual(response.status_code, 200)
                    self.assertContains(response, 'data-sidebar-navigation="pulpit-settings">')
                    sidebar_html = SidebarParser()
                    sidebar_html.feed(response.content.decode())
                    self.assertEqual(sidebar_html.visible_navigation, ['pulpit-settings'])
                    self.assertEqual(sidebar_html.active_settings, [section])
                    self.assertContains(response, 'space-settings-page pulpit-settings-page')
                    self.assertContains(response, f'data-pulpit-settings-tab="{section}"')
                    menu = response.content.decode().split('data-sidebar-navigation="pulpit-settings"', 1)[1].split('</nav>', 1)[0]
                    self.assertIn(
                        f'<a href="{self.settings_url()}" class="nav-link sidebar-primary-link sidebar-primary-link--standalone" data-settings-back',
                        menu,
                    )
                    self.assertLess(menu.index('data-settings-back'), menu.index('data-pulpit-settings-tab'))
                    self.assertIn('data-settings-back aria-label="Wróć"', menu)
                    self.assertEqual(menu.count('sidebar-primary-link--standalone'), 4)
                    self.assertNotIn('data-settings-category', menu)
                    self.assertNotContains(response, 'aria-labelledby="pulpit-modal-title"')
                    self.assertNotContains(response, 'data-pulpit-modal>')
                    sidebar = response.context['pulpit_settings_sidebar']
                    self.assertEqual(sidebar['tab'], section)
                    self.assertEqual([entry['label'] for entry in sidebar['links']],
                                     ['Ustawienia', 'Udostępnienia', 'Linki do dołączenia'])
                    if section == 'settings':
                        self.assertContains(response, 'name="description"')
                    else:
                        self.assertContains(response, 'aria-label="Osoby z dostępem do pulpitu"')
                        self.assertContains(response, self.reader.email)
                        access_html = response.content.decode().split('member-access-toolbar', 1)[1]
                        toolbar = access_html.split('data-settings-member-table', 1)[0]
                        self.assertNotIn('>Zapisz</button>', toolbar)
                        self.assertNotIn('>Anuluj</button>', toolbar)
                        self.assertContains(response, 'Zmień osoby z dostępem</summary>')

    def test_numeric_and_management_settings_links_preserve_filters_and_return_path(self):
        for scoped in (False, True):
            prefix = scoped_workplace_app_path(self.workspace, 'dashboards') if scoped else '/dashboards/'
            for identifier in (self.dashboard.pk, self.dashboard.slug):
                for suffix, section in [('edit/', 'settings'), ('access/', 'access')]:
                    target = f'{prefix}manage/{identifier}/{suffix}?q=Plan&page=2'
                    response = self.navigation(target, scoped)
                    self.assertEqual(response.status_code, 200)
                    result = response.json()
                    self.assertEqual(result['shell']['mode'], 'pulpit-settings')
                    self.assertEqual(result['shell']['settings_category'], 'pulpits')
                    sidebar = result['shell']['pulpit_settings']
                    self.assertEqual(sidebar['tab'], section)
                    settings_query = 'return_to=settings&q=Plan&page=2'
                    self.assertEqual([row['url'] for row in sidebar['links']],
                                     [self.settings_url('settings', q='Plan', page=2),
                                      sharing_url(self.workspace, 'dashboards', self.dashboard.pk, settings_query=settings_query),
                                      sharing_url(self.workspace, 'dashboards', self.dashboard.pk, 'links', settings_query=settings_query)])
                    return_url = scoped_workplace_app_path(self.workspace, 'dashboards') + '?q=Plan&page=2'
                    self.assertEqual(result['page']['data']['return_url'], return_url)
                    self.assertEqual(result['shell']['settings_back'], {'url': self.settings_url(q='Plan', page=2), 'label': 'Wróć'})

    def test_workspace_settings_opens_and_saves_both_sections_as_dashboard_owner(self):
        filters = {'q': 'Pulpit', 'visibility': 'selected'}
        for section, data in [('settings', {'name': 'Pulpit po zmianie'}),
                              ('access', {'visibility': 'selected', 'shared_with': [self.reader.pk]})]:
            with self.subTest(section=section):
                target = self.settings_url(section, **filters)
                native = self.client.get(target)
                self.assertContains(native, 'data-sidebar-navigation="pulpit-settings">')
                self.assertEqual(native.context['return_url'], self.settings_url(**filters))
                result = self.navigation(target).json()
                self.assertEqual(result['page']['type'], 'pulpit-edit')
                self.assertEqual(result['page']['data']['section'], section)
                self.assertEqual(result['shell']['pulpit_settings']['tab'], section)
                self.assertEqual(result['shell']['settings_back']['url'], self.settings_url(**filters))
                action = result['page']['data']['action']
                self.assertEqual(action, native.context['action'])
                if section == 'settings':
                    endpoint = self.api() + '?' + urlencode({'url': action})
                    invalid = self.client.post(endpoint, {'name': ''})
                    self.assertEqual(invalid.status_code, 400)
                    self.assertEqual(invalid.json()['data']['return_url'], self.settings_url(**filters))
                self.assertEqual(self.client.post(action, data).url, target)
        self.dashboard.refresh_from_db()
        self.assertEqual(self.dashboard.name, 'Pulpit po zmianie')
        self.assertEqual(list(self.dashboard.shared_with.all()), [self.reader])

    def test_workspace_visibility_revokes_pulpit_links_in_every_settings_route(self):
        for suffix, values, status in [
            ('edit/', {'name': self.dashboard.name}, 302),
            ('access/', {}, 302),
            ('team/', {'action': 'visibility'}, 200),
            ('team/', {'action': 'save', 'members': '[]'}, 200),
        ]:
            with self.subTest(suffix=suffix, values=values):
                self.dashboard.refresh_from_db()
                link = ResourceInviteLink.objects.create(dashboard=self.dashboard, created_by=self.creator)
                response = self.client.post(self.url(suffix), {'visibility': 'workspace',
                                            'revision': self.dashboard.revision, **values})
                self.assertEqual(response.status_code, status)
                link.refresh_from_db()
                self.assertIsNotNone(link.revoked_at)
                Dashboard.objects.filter(pk=self.dashboard.pk).update(visibility=Dashboard.Visibility.PRIVATE)

    def test_invalid_page_save_retains_values_and_native_form_can_be_resubmitted(self):
        for scoped in (False, True):
            response = self.post({'name': '', 'description': 'Zachowany szkic'}, 'edit/', scoped)
            self.assertEqual(response.status_code, 400)
            page = response.json()['data']
            self.assertEqual(page['settings_sidebar']['tab'], 'settings')
            fields = {field['name']: field for field in page['form']['fields']}
            self.assertTrue(fields['name']['errors'])
            self.assertEqual(fields['description']['value'], 'Zachowany szkic')
            native = self.client.post(self.url('edit/', scoped), {'name': '', 'description': 'Zachowany szkic'})
            self.assertContains(native, 'data-sidebar-navigation="pulpit-settings">', status_code=400)
            self.assertContains(native, 'Zachowany szkic', status_code=400)
            saved = self.client.post(self.url('edit/', scoped), {'name': 'Plan pracy', 'description': 'Zachowany szkic'})
            self.assertEqual(saved.status_code, 302)
            self.assertEqual(saved['Location'], self.url('edit/'))
            self.dashboard.refresh_from_db()
            self.assertEqual(self.dashboard.description, 'Zachowany szkic')
            self.assertEqual(self.dashboard.memberships.get(user=self.reader).role, 'observer')

    def test_native_access_save_stays_in_its_section_with_management_filters(self):
        for scoped in (False, True):
            prefix = scoped_workplace_app_path(self.workspace, 'dashboards') if scoped else '/dashboards/'
            target = f'{prefix}manage/{self.dashboard.slug}/access/?q=Plan&page=2'
            saved = self.client.post(target, {'visibility': 'selected', 'shared_with': [self.reader.pk]})
            self.assertEqual(saved.status_code, 302)
            self.assertEqual(saved['Location'], scoped_workplace_app_path(
                self.workspace, 'dashboards', f'manage/{self.dashboard.slug}/access/') + '?q=Plan&page=2')

    def test_admin_uses_both_pages_without_owner_only_visibility_control(self):
        self.dashboard.memberships.create(user=self.recipient, role='admin')
        self.login(self.recipient)
        for scoped in (False, True):
            for suffix in ('edit/', 'access/'):
                result = self.navigation(self.url(suffix, scoped), scoped)
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json()['shell']['mode'], 'pulpit-settings')
                self.assertFalse(result.json()['page']['data']['team']['is_owner'])
            settings = self.get('edit/', scoped).json()['data']
            self.assertTrue(next(field for field in settings['form']['fields'] if field['name'] == 'visibility')['disabled'])
            native = self.client.get(self.url('access/', scoped))
            self.assertContains(native, 'aria-label="Osoby z dostępem do pulpitu"')
            self.assertNotContains(native, 'data-pulpit-edit-form')

    def test_observer_and_revoked_admin_cannot_open_or_submit_stale_settings(self):
        membership = self.dashboard.memberships.create(user=self.recipient, role='admin')
        self.login(self.recipient)
        self.assertEqual(self.navigation(self.url('edit/')).status_code, 200)
        membership.role = 'observer'
        membership.save(update_fields=['role'])
        for tab in ('settings', 'access'):
            self.assertEqual(self.navigation(self.settings_url(tab)).status_code, 403)
        for scoped in (False, True):
            for suffix in ('edit/', 'access/'):
                self.assertEqual(self.navigation(self.url(suffix, scoped), scoped).status_code, 403)
                self.assertEqual(self.post({'name': 'Niedozwolone', 'visibility': 'workspace'}, suffix, scoped).status_code, 403)
        membership.delete()
        self.assertEqual(self.navigation(self.url('edit/')).status_code, 404)
        self.assertEqual(self.post({'name': 'Niedozwolone'}, 'edit/').status_code, 404)

    def test_settings_navigation_does_not_cross_workspace_or_disabled_module(self):
        self.assertEqual(self.navigation(self.url('edit/', dashboard=self.foreign)).status_code, 404)
        self.assertEqual(self.navigation(self.settings_url('settings', dashboard=self.foreign)).status_code, 404)
        self.assertEqual(self.navigation(self.settings_url() + '&pulpit=').status_code, 404)
        self.workspace.disabled_modules = ['dashboards']
        self.workspace.save(update_fields=['disabled_modules'])
        for suffix in ('edit/', 'access/'):
            self.assertEqual(self.navigation(self.url(suffix)).status_code, 404)
        for tab in ('settings', 'access'):
            self.assertEqual(self.navigation(self.settings_url(tab)).status_code, 404)
        self.workspace.disabled_modules = []
        self.workspace.save(update_fields=['disabled_modules'])
        membership = WorkplaceMembership.objects.get(workplace=self.workspace, user=self.creator)
        membership.is_active = False
        membership.save(update_fields=['is_active'])
        self.assertEqual(self.navigation(self.url('edit/')).status_code, 403)

    def test_workspace_guest_cannot_open_settings_or_submit_through_legacy_actions(self):
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.creator).update(role='guest')
        for tab, suffix in [('settings', 'edit/'), ('access', 'access/')]:
            self.assertEqual(self.navigation(self.settings_url(tab)).status_code, 403)
            action = self.url(suffix) + '?return_to=settings'
            self.assertEqual(self.client.post(action, {'name': 'Niedozwolone'}).status_code, 403)
