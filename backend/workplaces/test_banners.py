from unittest.mock import patch
from urllib.parse import urlsplit

from django.contrib.auth import get_user_model
from django.core.files.storage import InMemoryStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.templatetags.static import static
from django.test import Client, TestCase
from django.urls import reverse
from django.utils.html import escape

from core.banners import PRESETS
from .models import Workplace, WorkplaceMembership, create_workplace_for_user
from .services import scoped_workplace_app_path, workplace_management_url
from .test_avatars import PNG


class WorkplaceBannerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='banner-owner', email='owner@example.test')
        cls.admin = users.create_user(username='banner-admin', email='admin@example.test')
        cls.member = users.create_user(username='banner-member', email='member@example.test')
        cls.guest = users.create_user(username='banner-guest', email='guest@example.test')
        cls.active = create_workplace_for_user(cls.owner, 'Bieżący')
        cls.selected = create_workplace_for_user(cls.owner, 'Wybrany', avatar='rocket')
        WorkplaceMembership.objects.create(workplace=cls.active, user=cls.admin, role='guest')
        WorkplaceMembership.objects.create(workplace=cls.active, user=cls.member, role='admin')
        for user, role in ((cls.admin, 'admin'), (cls.member, 'member'), (cls.guest, 'guest')):
            WorkplaceMembership.objects.create(workplace=cls.selected, user=user, role=role)
        cls.directory = reverse('workplaces:workplaces')
        cls.settings_url = workplace_management_url(cls.selected) + '&tab=main'
        cls.update_url = reverse('workplaces:update', args=[cls.selected.pk])
        cls.image_url = reverse('workplaces:banner', args=[cls.selected.pk])
        cls.scoped_api = scoped_workplace_app_path(cls.active, 'api', 'v1/page/')

    def setUp(self):
        self.storage = InMemoryStorage()
        self.enterContext(patch.object(Workplace._meta.get_field('banner_image'), 'storage', self.storage))
        self.client.force_login(self.owner)
        session = self.client.session
        session['active_workplace_id'] = self.active.pk
        session.save()

    def edit(self, **values):
        return self.client.post(
            self.scoped_api, {'name': self.selected.name, 'tab': 'main', **values},
            query_params={'url': self.update_url},
        )

    def upload(self, **values):
        response = self.edit(
            banner_choice='custom', banner_file=SimpleUploadedFile('banner.png', PNG, 'image/png'), **values,
        )
        self.assertEqual(response.status_code, 200)
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.banner_choice, 'custom')
        self.assertEqual(urlsplit(self.selected.banner_url).path, self.image_url)
        return self.selected.banner_url

    def test_for_you_banner_editor_requires_management_in_the_active_workspace(self):
        editor = reverse('workplaces:edit-banner', args=[self.selected.pk])
        api = scoped_workplace_app_path(self.selected, 'api', 'v1/page/')
        home = scoped_workplace_app_path(self.selected, 'for-you')
        version = self.client.get(api, {'url': editor}).json()['version']
        change = {'banner_version': version, 'banner_choice': 'scrum'}
        # The owner manages both Workspaces, but the banner must match the current page.
        self.assertEqual(self.client.get(self.scoped_api, {'url': editor}).status_code, 403)
        self.assertEqual(self.client.post(self.scoped_api, change, query_params={'url': editor}).status_code, 403)
        for user in (self.owner, self.admin, self.member, self.guest):
            with self.subTest(user=user):
                self.client.force_login(user)
                response = self.client.get(home)
                data = self.client.get(api, {'url': home}).json()['data']
                if user in (self.owner, self.admin):
                    self.assertContains(response, 'popovertarget="pulpit-actions-for-you"', count=1)
                    self.assertContains(response, 'id="pulpit-actions-for-you" class="tasks-section-menu documents-item-menu pulpit-actions-menu" popover="auto"')
                    self.assertContains(response, 'Zmień baner')
                    self.assertContains(response, f'href="{escape(self.settings_url)}"')
                    self.assertEqual(data['banner_edit_url'], editor)
                else:
                    self.assertNotContains(response, 'pulpit-actions-for-you')
                    self.assertNotContains(response, 'Zmień baner')
                    self.assertEqual(data['banner_edit_url'], '')
                    self.assertEqual(self.client.get(api, {'url': editor}).status_code, 403)
                    self.assertEqual(self.client.post(api, change, query_params={'url': editor}).status_code, 403)

    def test_for_you_admin_can_upload_crop_and_reset_only_the_banner(self):
        self.client.force_login(self.admin)
        api = scoped_workplace_app_path(self.selected, 'api', 'v1/page/')
        target = {'url': reverse('workplaces:edit-banner', args=[self.selected.pk])}
        initial = self.client.get(api, target).json()
        settings = self.client.get(api, {'url': self.settings_url}).json()['data']['team']['form']['banner']
        self.assertEqual(initial, settings)
        saved = self.client.post(api, {
            'banner_version': initial['version'], 'banner_choice': 'custom',
            'banner_file': SimpleUploadedFile('banner.png', PNG, 'image/png'),
            'banner_x': 20, 'banner_y': 70, 'banner_zoom': 1.5,
            'name': 'Inna nazwa', 'avatar': 'leaf', 'description': 'Inny opis', 'modules_submitted': '1',
        }, query_params=target)
        self.selected.refresh_from_db()
        self.assertEqual(saved.json(), {
            'banner_url': self.selected.banner_url, 'banner_preset': 'custom',
            'banner_crop': {'x': 20, 'y': 70, 'zoom': 1.5},
        })
        self.assertEqual((self.selected.name, self.selected.avatar, self.selected.description,
                          self.selected.disabled_modules), ('Wybrany', 'rocket', '', []))
        self.assertEqual(b''.join(self.client.get(self.selected.banner_url).streaming_content), PNG)
        current = self.client.get(api, target).json()
        self.assertEqual(current['crop'], saved.json()['banner_crop'])
        with self.captureOnCommitCallbacks(execute=True):
            reset = self.client.post(api, {
                'banner_version': current['version'], 'banner_choice': '',
            }, query_params=target)
        self.assertEqual(reset.json(), {
            'banner_url': initial['url'], 'banner_preset': initial['default'], 'banner_crop': initial['crop'],
        })
        self.assertFalse(self.storage.exists(self.selected.banner_image.name))

    def test_for_you_rejects_missing_or_stale_version_and_invalid_upload(self):
        api = '/api/v1/page/'
        target = {'url': reverse('workplaces:edit-banner', args=[self.active.pk])}
        home = self.client.get(reverse('for_you'))
        self.assertEqual(home.context['frontend_bootstrap']['data']['banner_edit_url'], target['url'])
        version = self.client.get(api, target).json()['version']
        saved = self.client.post(api, {'banner_version': version, 'banner_choice': 'scrum'}, query_params=target)
        self.assertEqual(saved.json()['banner_preset'], 'scrum')
        current = self.client.get(api, target).json()['version']
        for values in (
            {'banner_choice': 'summit'},
            {'banner_version': version, 'banner_choice': 'summit'},
            {'banner_version': current, 'banner_choice': 'custom',
             'banner_file': SimpleUploadedFile('broken.png', b'bad', 'image/png')},
        ):
            with self.subTest(values=values):
                response = self.client.post(api, values, query_params=target)
                self.assertEqual(response.status_code, 400)
                self.assertTrue(response.json()['message'])
                if values.get('banner_version') != current:
                    self.assertIn('Zamknij okno', response.json()['message'])
        self.active.refresh_from_db()
        self.assertEqual(self.active.banner_choice, 'scrum')
        self.assertEqual(self.storage.listdir(''), ([], []))

    def test_settings_offer_shared_presets_and_persist_crop_only_on_selected_workspace(self):
        initial = self.client.get('/api/v1/page/', {'url': self.settings_url}).json()['data']['team']['form']['banner']
        self.assertEqual((initial['default'], initial['selected']), ('station', ''))
        self.assertEqual(initial['url'], static('img/marathon/stacja.webp'))
        self.assertEqual(initial['crop'], {'x': 50, 'y': 50, 'zoom': 1})
        self.assertEqual(initial['max_size'], 5 * 1024 * 1024)
        self.assertEqual([preset['key'] for preset in initial['presets']], list(PRESETS))
        self.assertEqual(self.client.get(self.image_url).status_code, 404)
        saved = self.edit(banner_choice='solstice', banner_x=0, banner_y=100, banner_zoom=4)
        self.assertEqual(saved.json()['redirect'], self.settings_url)
        self.assertEqual(self.edit(description='Nowy opis').status_code, 200)
        team = self.client.get(self.scoped_api, {'url': self.settings_url}).json()['data']['team']
        banner = team['form']['banner']
        self.assertEqual((banner['selected'], banner['url']), ('solstice', static(PRESETS['solstice'][1])))
        self.assertEqual(banner['crop'], {'x': 0, 'y': 100, 'zoom': 4})
        self.selected.refresh_from_db()
        self.active.refresh_from_db()
        self.assertEqual((self.selected.avatar, self.selected.description), ('rocket', 'Nowy opis'))
        self.assertEqual((self.active.banner_url, self.active.banner_crop), (initial['url'], initial['crop']))
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_creation_ignores_banner_fields(self):
        form = self.client.get(self.scoped_api, {'url': self.directory}).json()['data']['create_form']
        self.assertNotIn('banner', form)
        self.assertFalse(any(field['name'].startswith('banner_') for field in form['fields']))
        response = self.client.post(self.directory, {
            'name': 'Nowy', 'banner_choice': 'custom', 'banner_zoom': 4,
            'banner_file': SimpleUploadedFile('banner.png', PNG, 'image/png'),
        })
        self.assertEqual(response.status_code, 302)
        item = Workplace.objects.get(name='Nowy')
        self.assertEqual(item.banner_choice, '')
        self.assertEqual(item.banner_crop, {'x': 50, 'y': 50, 'zoom': 1})
        self.assertEqual(self.storage.listdir(''), ([], []))

    def test_old_crop_cannot_reset_new_upload_even_on_retry_or_from_legacy_picker(self):
        initial = self.client.get(self.scoped_api, {'url': self.settings_url}).json()['data']['team']['form']['banner']
        version = initial['version']
        self.assertContains(self.client.get(self.settings_url), f'name="banner_version" value="{version}"')
        url = self.upload(banner_version=version, banner_zoom=1.5)
        name = self.selected.banner_image.name
        crop = dict(banner_choice=initial['selected'], banner_x=50, banner_y=50, banner_zoom=2)
        for extra in ({'banner_version': version}, {}):
            with self.subTest(extra=extra), self.captureOnCommitCallbacks(execute=True):
                result = self.edit(**crop, description='Nie zapisuj', **extra)
                self.assertEqual(result.status_code, 400)
                form = result.json()['data']['team']['form']
                self.assertTrue(next(field for field in form['fields'] if field['name'] == 'banner_choice')['errors'])
                self.assertEqual(form['banner']['version'], extra.get('banner_version', ''))
                self.assertEqual(self.edit(**crop, banner_version=form['banner']['version']).status_code, 400)
        self.selected.refresh_from_db()
        self.assertEqual((self.selected.banner_url, self.selected.banner_zoom, self.selected.description), (url, 1.5, ''))
        self.assertTrue(self.storage.exists(name))
        current = self.client.get(self.scoped_api, {'url': self.settings_url}).json()['data']['team']['form']['banner']
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.edit(**crop, banner_version=current['version']).status_code, 200)
        self.assertFalse(self.storage.exists(name))

    def test_admin_in_selected_workspace_can_upload_and_recrop_while_guest_in_active_workspace(self):
        self.client.force_login(self.admin)
        url = self.upload(banner_x=12.5, banner_y=80, banner_zoom=1.5)
        self.assertEqual(self.selected.banner_crop, {'x': 12.5, 'y': 80, 'zoom': 1.5})
        with patch.object(self.storage, 'save', wraps=self.storage.save) as store, \
                patch.object(self.storage, 'delete', wraps=self.storage.delete) as delete, \
                self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(self.update_url, {
                'name': self.selected.name, 'tab': 'main', 'banner_y': 25.25, 'banner_zoom': 1,
            })
        self.assertRedirects(response, self.settings_url, fetch_redirect_response=False)
        store.assert_not_called()
        delete.assert_not_called()
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.banner_url, url)
        self.assertEqual(self.selected.banner_crop, {'x': 12.5, 'y': 25.25, 'zoom': 1})
        self.assertEqual(b''.join(self.client.get(url).streaming_content), PNG)
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_download_checks_membership_and_edits_require_management(self):
        url = self.upload()
        self.assertEqual(self.client.post(url).status_code, 405)
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)
        for user in (self.member, self.guest):
            with self.subTest(user=user):
                self.client.force_login(user)
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response['Cache-Control'], 'private, no-store')
                self.assertEqual(response['Content-Type'], 'image/png')
                self.assertEqual(response['X-Content-Type-Options'], 'nosniff')
                self.assertEqual(b''.join(response.streaming_content), PNG)
                self.assertEqual(self.client.post(self.update_url, {
                    'name': self.selected.name, 'banner_choice': 'scrum', 'banner_zoom': 3,
                }).status_code, 403)
                self.selected.memberships.filter(user=user).update(is_active=False)
                self.assertEqual(self.client.get(url).status_code, 404)
                self.assertEqual(self.client.post(self.update_url, {'name': 'Zmiana'}).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 302)
        csrf = Client(enforce_csrf_checks=True)
        csrf.force_login(self.owner)
        self.assertEqual(csrf.post(self.update_url, {'name': 'Zmiana', 'banner_choice': ''}).status_code, 403)
        self.selected.refresh_from_db()
        self.assertEqual((self.selected.banner_url, self.selected.banner_zoom), (url, 1))

    def test_invalid_banner_keeps_all_settings_and_returns_field_errors(self):
        self.assertEqual(self.edit(banner_choice='scrum', banner_zoom=2).status_code, 200)
        for field, value in (
            ('banner_choice', 'unknown'), ('banner_choice', 'custom'),
            ('banner_file', SimpleUploadedFile('broken.png', b'bad', 'image/png')),
            ('banner_file', SimpleUploadedFile('large.png', PNG + bytes(5 * 1024 * 1024), 'image/png')),
            ('banner_x', -1), ('banner_y', 101), ('banner_zoom', 'nan'),
            ('banner_zoom', '0.99'), ('banner_zoom', '4.01'),
        ):
            with self.subTest(field=field, value=value):
                response = self.edit(name='Zmiana', avatar='leaf', **{field: value})
                self.assertEqual(response.status_code, 400)
                form = response.json()['data']['team']['form']
                self.assertTrue(next(item for item in form['fields'] if item['name'] == field)['errors'])
        self.selected.refresh_from_db()
        self.assertEqual((self.selected.name, self.selected.avatar), ('Wybrany', 'rocket'))
        self.assertEqual((self.selected.banner_choice, self.selected.banner_zoom), ('scrum', 2))
        self.assertEqual(self.storage.listdir(''), ([], []))

    def test_failed_replacement_preserves_old_file_and_discards_new_one(self):
        url = self.upload(banner_zoom=2)
        directory, filename = self.selected.banner_image.name.rsplit('/', 1)
        with patch.object(Workplace, 'save', side_effect=RuntimeError('save failed')):
            with self.assertRaises(RuntimeError):
                self.upload(banner_zoom=3)
        self.selected.refresh_from_db()
        self.assertEqual((self.selected.banner_url, self.selected.banner_zoom), (url, 2))
        self.assertEqual(self.storage.listdir(directory)[1], [filename])

    def test_replacement_reset_and_deletion_cleanup_only_after_commit(self):
        first_url = self.upload(banner_zoom=2)
        first = self.selected.banner_image.name
        with self.captureOnCommitCallbacks(execute=True):
            second_url = self.upload(banner_zoom=3)
            self.assertTrue(self.storage.exists(first))
        self.assertNotEqual(first_url, second_url)
        self.assertFalse(self.storage.exists(first))
        second = self.selected.banner_image.name
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.edit(banner_choice='').status_code, 200)
            self.assertTrue(self.storage.exists(second))
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.banner_choice, '')
        self.assertEqual(self.selected.banner_crop, {'x': 50, 'y': 50, 'zoom': 1})
        self.assertFalse(self.storage.exists(second))
        self.assertEqual(self.client.get(second_url).status_code, 404)
        self.upload()
        last = self.selected.banner_image.name
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(reverse('workplaces:delete', args=[self.selected.pk]), {'name': self.selected.name})
            self.assertEqual(response.status_code, 302)
            self.assertTrue(self.storage.exists(last))
        self.assertFalse(self.storage.exists(last))
