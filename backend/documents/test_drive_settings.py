"""Verify the settings hub and full-page editor enforce the existing drive access."""

from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils.html import escape

from spaces.models import SpaceMembership
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path, workplace_settings_url
from workplaces.sharing import sharing_url
from .models import DocumentLibrary, Folder


class DriveSettingsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='drive-settings-owner', email='drive-settings-owner@example.test')
        cls.member = users.objects.create_user(username='drive-settings-member', email='drive-settings-member@example.test')
        cls.guest = users.objects.create_user(username='drive-settings-guest', email='drive-settings-guest@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Workspace testowy')
        for user, role in ((cls.member, 'member'), (cls.guest, 'guest')):
            WorkplaceMembership.objects.create(workplace=cls.workspace, user=user, role=role)
        cls.drive = DocumentLibrary.objects.create(
            owner=cls.owner, workplace=cls.workspace, name='Wspólny dysk', description='Pierwotny opis',
        )
        cls.private = DocumentLibrary.objects.create(
            owner=cls.owner, workplace=cls.workspace, created_by=cls.owner,
            name='Poufny dysk', visibility=DocumentLibrary.Visibility.PRIVATE,
        )
        space = make_space(user=cls.owner, workplace=cls.workspace, name='Przestrzeń z dyskiem')
        cls.linked = DocumentLibrary.objects.get(space=space)
        private_space = make_space(
            user=cls.owner, workplace=cls.workspace, name='Poufna przestrzeń',
            visibility='private', private_owner=cls.owner,
        )
        cls.private_linked = DocumentLibrary.objects.get(space=private_space)
        other_workspace = create_workplace_for_user(cls.owner, 'Drugi Workspace')
        cls.unrelated = DocumentLibrary.objects.create(
            owner=cls.owner, workplace=other_workspace, name='Dysk innego Workspace',
        )

    def settings_url(self, drive=None, **params):
        query = {'section': 'drives'}
        if drive:
            query['drive'] = drive.pk
        return workplace_settings_url(self.workspace, urlencode(query | params))

    def api_url(self, endpoint='page', *, scoped=True):
        suffix = f'v1/{endpoint}/'
        return scoped_workplace_app_path(self.workspace, 'api', suffix) if scoped else f'/api/{suffix}'

    def test_hub_lists_both_drive_types_and_keeps_search_on_return(self):
        self.client.force_login(self.owner)
        hub = self.client.get(workplace_settings_url(self.workspace))
        self.assertContains(hub, 'Ustawienia dysków')
        target = self.settings_url(q='Wspólny')
        native = self.client.get(target)
        self.assertContains(native, 'Wspólny dysk')
        result = self.client.get(self.api_url(), {'url': target})
        self.assertEqual(result.status_code, 200)
        drives = result.json()['data']['drives']
        self.assertEqual([(row['id'], row['url']) for row in drives],
                         [(self.drive.pk, self.settings_url(self.drive, q='Wspólny'))])
        editor = self.client.get(drives[0]['url'])
        self.assertContains(editor, 'Ustawienia dysku · Wspólny dysk')
        self.assertContains(editor, 'data-sidebar-navigation="drive-settings"')
        self.assertContains(editor, f'href="{escape(target)}"')

        native = self.client.get(self.settings_url())
        self.assertContains(native, '<th scope="col" data-document-column="key">')
        self.assertContains(native, '<th scope="col" data-document-column="visibility">')
        labels = {
            self.drive.pk: 'Cały Workspace', self.private.pk: 'Prywatny — wybrane osoby',
            self.linked.pk: 'Cały Workspace', self.private_linked.pk: 'Prywatny — wybrane osoby',
        }
        for drive in (self.drive, self.private, self.linked, self.private_linked):
            self.assertContains(native, f'<td data-document-column="key" title="{drive.key}">{drive.key}</td>', html=True)
            label = labels[drive.pk]
            self.assertContains(native, f'<td data-document-column="visibility" title="{label}">{label}</td>', html=True)
        self.assertContains(native, 'Samodzielny')
        self.assertContains(native, 'Dysk Przestrzeni')
        self.assertNotContains(native, 'tasks-empty-state__illustration--drives')

        result = self.client.get(self.api_url(), {'url': self.settings_url()})
        self.assertEqual(result.status_code, 200)
        rows = {row['id']: row for row in result.json()['data']['drives']}
        self.assertEqual({pk: row['visibility_label'] for pk, row in rows.items()}, labels)
        self.assertEqual({pk for pk, row in rows.items() if row['space_linked']}, {self.linked.pk, self.private_linked.pk})
        linked_settings = workplace_settings_url(
            self.workspace, urlencode({'section': 'spaces', 'space': self.linked.space.slug}),
        )
        self.assertEqual(rows[self.linked.pk]['url'], linked_settings)
        self.assertEqual(rows[self.linked.pk]['edit_url'], linked_settings)
        self.assertEqual(rows[self.linked.pk]['delete_url'], '')

    def test_hub_illustrates_an_empty_directory_but_not_an_empty_search(self):
        self.client.force_login(self.owner)
        empty_workspace = create_workplace_for_user(self.owner, 'Workspace bez dysków')
        empty = self.client.get(workplace_settings_url(empty_workspace, 'section=drives'))
        self.assertContains(empty, 'Brak dostępnych dysków.')
        self.assertContains(empty, 'tasks-empty-state__illustration--drives')

        missing = self.client.get(self.settings_url(q='nieistniejąca wartość'))
        self.assertContains(missing, 'Nie znaleziono dysków.')
        self.assertNotContains(missing, 'tasks-empty-state__illustration--drives')

    def test_hub_filters_both_drive_types_by_effective_visibility(self):
        self.client.force_login(self.owner)
        for visibility, expected in (
            ('workspace', {self.drive.pk, self.linked.pk}),
            ('private', {self.private.pk, self.private_linked.pk}),
        ):
            with self.subTest(visibility=visibility):
                result = self.client.get(self.api_url(), {'url': self.settings_url(visibility=visibility)})
                self.assertEqual(result.status_code, 200)
                self.assertEqual({row['id'] for row in result.json()['data']['drives']}, expected)

    def test_hub_lists_only_visible_drives_and_links_read_only_rows_to_contents(self):
        self.client.force_login(self.member)
        result = self.client.get(self.api_url(), {'url': self.settings_url()})
        self.assertEqual(result.status_code, 200)
        rows = {row['id']: row for row in result.json()['data']['drives']}
        self.assertEqual(set(rows), {self.drive.pk, self.linked.pk})
        self.assertTrue(rows[self.drive.pk]['edit_url'])
        self.assertTrue(rows[self.drive.pk]['delete_url'])
        self.assertEqual(rows[self.linked.pk]['edit_url'], '')

        SpaceMembership.objects.create(space=self.private_linked.space, user=self.guest, role='observer')
        self.client.force_login(self.guest)
        native = self.client.get('/settings/?section=drives', follow=True)
        self.assertContains(native, self.private_linked.name)
        self.assertNotContains(native, self.private.name)
        self.assertNotContains(native, self.unrelated.name)
        result = self.client.get(self.api_url(scoped=False), {'url': self.settings_url()}, follow=True)
        self.assertEqual(result.status_code, 200)
        rows = {row['id']: row for row in result.json()['data']['drives']}
        self.assertEqual(set(rows), {self.drive.pk, self.linked.pk, self.private_linked.pk})
        documents_url = scoped_workplace_app_path(self.workspace, 'documents')
        for pk, row in rows.items():
            self.assertEqual(row['url'], f'{documents_url}?library={pk}')
            self.assertEqual(row['edit_url'], '')
            self.assertEqual(row['delete_url'], '')
        self.assertEqual(self.client.get(rows[self.private_linked.pk]['url']).status_code, 200)

    def test_scoped_navigation_and_legacy_settings_addresses_open_full_page(self):
        self.client.force_login(self.owner)
        target = self.settings_url(self.drive)
        self.client.get(workplace_settings_url(self.workspace))
        for scoped in (False, True):
            with self.subTest(scoped=scoped):
                settings_prefix = workplace_settings_url(self.workspace) if scoped else '/settings/'
                url = settings_prefix + '?' + urlencode({'section': 'drives', 'drive': self.drive.pk})
                legacy_prefix = scoped_workplace_app_path(self.workspace, 'documents') if scoped else '/documents/'
                legacy_edit = f'{legacy_prefix}libraries/{self.drive.pk}/edit/'
                for entry in (url, legacy_edit):
                    page = self.client.get(self.api_url('navigation', scoped=scoped), {'url': entry}, follow=True)
                    self.assertEqual(page.status_code, 200)
                    data = page.json()
                    if entry != target:
                        self.assertEqual(data, {'redirect': target})
                        page = self.client.get(self.api_url('navigation', scoped=scoped), {'url': target}, follow=True)
                        self.assertEqual(page.status_code, 200)
                        data = page.json()
                    self.assertEqual(data['shell']['mode'], 'drive-settings')
                    self.assertEqual(data['page']['type'], 'drive-settings')
                    self.assertEqual(data['page']['url'], target)
                    self.assertIn(self.drive.name, data['page']['title'])

    def test_api_and_native_save_reopen_the_same_editor_and_show_validation(self):
        self.client.force_login(self.owner)
        filters = {'q': 'Wspólny', 'visibility': 'workspace', 'sort': 'updated_desc'}
        target = self.settings_url(self.drive, **filters)
        page = self.client.get(self.api_url(), {'url': target}).json()
        action = page['data']['action']
        self.assertEqual(page['data']['return_url'], self.settings_url(**filters))
        invalid = {'name': self.private.name, 'description': 'Szkic opisu'}
        failed = self.client.post(self.api_url(), invalid, query_params={'url': action})
        self.assertEqual(failed.status_code, 400)
        self.assertContains(self.client.post(action, invalid), 'Dysk o tej nazwie już istnieje', status_code=400)
        self.drive.refresh_from_db()
        self.assertEqual(self.drive.description, 'Pierwotny opis')

        updated = {'name': 'Nowa nazwa', 'description': 'Zmieniony opis', 'color': '#d7373f'}
        saved = self.client.post(self.api_url(), updated, query_params={'url': action})
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json()['url'], target)
        share_links = {item['key']: item['url'] for item in saved.json()['settings_links']}
        settings_query = urlencode({'return_to': 'settings', **filters})
        for section in ('members', 'links'):
            self.assertEqual(share_links[section], sharing_url(
                self.workspace, 'documents', self.drive.pk, section, settings_query=settings_query,
            ))
        self.assertContains(self.client.get(target), 'Ustawienia dysku · Nowa nazwa')
        self.drive.refresh_from_db()
        self.assertEqual((self.drive.name, self.drive.description, self.drive.color),
                         ('Nowa nazwa', 'Zmieniony opis', '#d7373f'))

        response = self.client.post(action, dict(updated, description='Opis z Django'))
        self.assertRedirects(response, target)
        self.drive.refresh_from_db()
        self.assertEqual(self.drive.description, 'Opis z Django')

    def test_create_generates_short_letter_keys_and_chooses_an_available_variant(self):
        self.client.force_login(self.owner)
        create = scoped_workplace_app_path(self.workspace, 'documents', 'libraries/create/')
        self.assertContains(self.client.get(create), 'name="key"')
        self.assertContains(self.client.get(create), 'data-catalog-key="D"')

        for name in ('123', 'Wycena detaliczna', 'IT'):
            response = self.client.post(self.api_url(), {'name': name}, query_params={'url': create})
            self.assertEqual(response.status_code, 200)
        drives = dict(DocumentLibrary.objects.filter(workplace=self.workspace).values_list('name', 'key'))
        self.assertEqual(drives['123'], 'JD')
        self.assertEqual(drives['IT'], 'I')
        self.assertTrue(drives['Wycena detaliczna'].startswith('WD'))
        self.assertNotEqual(drives['Wycena detaliczna'], self.drive.key)

    def test_edit_key_validates_format_and_length_and_keeps_existing_urls(self):
        self.client.force_login(self.owner)
        target = self.settings_url(self.drive)
        action = self.client.get(self.api_url(), {'url': target}).json()['data']['action']
        for key, message in (('PD', 'Wolna propozycja'), ('K1', 'wielkich liter'), ('LONGER', 'wielkich liter')):
            with self.subTest(key=key):
                response = self.client.post(self.api_url(), {'name': self.drive.name, 'key': key},
                                            query_params={'url': action})
                self.assertEqual(response.status_code, 400)
                errors = next(field['errors'] for field in response.json()['data']['form']['fields'] if field['name'] == 'key')
                self.assertIn(message, errors[0])
        self.assertContains(self.client.post(action, {'name': 'IT', 'key': 'IT'}),
                            'Klucz musi być krótszy', status_code=400)
        self.assertContains(self.client.post(action, {'name': 'I', 'key': 'I'}),
                            'Nazwa musi mieć co najmniej 2 znaki', status_code=400)

        self.assertRedirects(self.client.post(action, {'name': self.drive.name, 'key': 'arch'}), target)
        response = self.client.post(self.api_url(), {'name': 'Wspólny dysk po zmianie'}, query_params={'url': action})
        self.assertEqual(response.status_code, 200)
        self.drive.refresh_from_db()
        self.assertEqual(self.drive.key, 'ARCH')
        result = self.client.get(self.api_url(), {'url': self.settings_url(q='arch')}).json()['data']['drives']
        self.assertEqual([(row['id'], row['key']) for row in result], [(self.drive.pk, 'ARCH')])
        drive_url = scoped_workplace_app_path(self.workspace, 'documents') + f'?library={self.drive.pk}'
        self.assertContains(self.client.get(drive_url), self.drive.name)

    def test_linked_drive_gets_a_key_and_keeps_it_when_space_name_changes(self):
        self.assertEqual(self.linked.key, 'PZD')
        space = self.linked.space
        space.name = 'Nowa nazwa Przestrzeni'
        space.save(update_fields=['name'])
        self.linked.refresh_from_db()
        self.assertEqual((self.linked.name, self.linked.key), (space.name, 'PZD'))

    def test_linked_drive_key_can_be_changed_by_space_managers_in_space_settings(self):
        space = self.linked.space
        settings = workplace_settings_url(self.workspace, urlencode({'section': 'spaces', 'space': space.slug}))
        action = scoped_workplace_app_path(self.workspace, 'space', f'{space.slug}/edit/') + '?return_to=settings'
        self.client.force_login(self.owner)
        self.assertContains(self.client.get(settings), 'Klucz dysku')
        self.assertContains(self.client.get(settings), 'name="drive_key"')

        data = {'name': space.name, 'visibility': space.visibility, 'drive_key': 'WD'}
        conflict = self.client.post(self.api_url(), data, query_params={'url': action})
        self.assertEqual(conflict.status_code, 400)
        fields = {field['name']: field for field in conflict.json()['data']['form']['fields']}
        self.assertIn('Wolna propozycja', fields['drive_key']['errors'][0])

        self.client.force_login(self.member)
        self.assertEqual(self.client.post(action, data).status_code, 403)
        self.linked.refresh_from_db()
        self.assertEqual(self.linked.key, 'PZD')

        self.client.force_login(self.owner)
        success = self.client.post(self.api_url(), data | {'name': 'IT', 'key': 'I', 'drive_key': 'z'},
                                   query_params={'url': action})
        self.assertEqual(success.status_code, 200)
        self.linked.refresh_from_db()
        self.assertEqual((self.linked.name, self.linked.key), ('IT', 'Z'))

    def test_hidden_linked_foreign_and_read_only_drives_cannot_be_edited(self):
        for user, drive, status in (
            (self.member, self.private, 404),
            (self.owner, self.linked, 403),
            (self.owner, self.unrelated, 404),
            (self.guest, self.drive, 403),
        ):
            with self.subTest(user=user.username, drive=drive.name):
                self.client.force_login(user)
                target = self.settings_url(drive)
                self.assertEqual(self.client.get(target).status_code, status)
                edit = scoped_workplace_app_path(self.workspace, 'documents', f'libraries/{drive.pk}/edit/')
                result = self.client.post(self.api_url(), {'name': 'Niedozwolona zmiana'},
                                          query_params={'url': edit})
                self.assertEqual(result.status_code, status)
                self.assertFalse(DocumentLibrary.objects.filter(name='Niedozwolona zmiana').exists())

    def test_settings_delete_requires_an_empty_writable_drive_and_preserves_search(self):
        self.client.force_login(self.owner)
        target = self.settings_url(q='Wspólny', visibility='workspace', sort='updated_desc')
        data = self.client.get(self.api_url(), {'url': target}).json()['data']
        action = data['drives'][0]['delete_url']

        self.client.force_login(self.guest)
        denied = self.client.post(self.api_url(), query_params={'url': action})
        self.assertEqual(denied.status_code, 403)

        self.client.force_login(self.owner)
        folder = Folder.objects.create(owner=self.owner, workplace=self.workspace,
                                       library=self.drive, name='Umowy')
        conflict = self.client.post(self.api_url(), query_params={'url': action})
        self.assertEqual(conflict.status_code, 409)
        self.assertTrue(DocumentLibrary.objects.filter(pk=self.drive.pk).exists())
        folder.delete()

        deleted = self.client.post(self.api_url(), query_params={'url': action})
        self.assertEqual(deleted.json()['redirect'], target)
        self.assertFalse(DocumentLibrary.objects.filter(pk=self.drive.pk).exists())

    def test_disabling_documents_also_disables_drive_settings(self):
        self.workspace.disabled_modules = ['documents']
        self.workspace.save(update_fields=['disabled_modules'])
        self.client.force_login(self.owner)
        hub = self.client.get(workplace_settings_url(self.workspace))
        self.assertNotContains(hub, 'Ustawienia dysków')
        self.assertEqual(self.client.get(self.settings_url()).status_code, 404)
        self.assertEqual(self.client.get(self.settings_url(self.drive)).status_code, 404)
