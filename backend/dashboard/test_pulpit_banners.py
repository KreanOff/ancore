import base64
import hashlib
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.contrib.staticfiles import finders
from django.core.files.storage import InMemoryStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.templatetags.static import static
from django.test import TestCase

from core.banners import PRESETS
from core.upload_validation import validate_image_bytes
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import Dashboard, DashboardMembership


PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')


class DashboardBannerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='banner-owner', email='owner@example.test')
        cls.viewer = users.objects.create_user(username='banner-viewer', email='viewer@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Pulpity z banerem')
        cls.other = create_workplace_for_user(cls.owner, 'Inny Workspace')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.viewer)
        cls.dashboard = Dashboard.objects.create(owner=cls.owner, workplace=cls.workspace,
                                                 created_by=cls.owner, name='Plan', visibility='private')

    def setUp(self):
        self.client.force_login(self.owner)
        self.storage = InMemoryStorage()
        self.enterContext(patch.object(Dashboard._meta.get_field('banner_image'), 'storage', self.storage))

    def path(self, suffix=''):
        return scoped_workplace_app_path(self.workspace, 'dashboards', self.dashboard.slug + '/' + suffix)

    def endpoint(self, path):
        return scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') + '?' + urlencode({'url': path})

    def save(self, **changes):
        return self.client.post(self.endpoint(self.path('edit/')), {'name': self.dashboard.name, **changes})

    def upload(self, **crop):
        response = self.save(banner_choice='custom', banner_file=SimpleUploadedFile('baner.png', PNG, 'image/png'), **crop)
        self.assertEqual(response.status_code, 200)
        self.dashboard.refresh_from_db()
        self.assertEqual(response.json()['form']['banner']['selected'], 'custom')
        self.assertEqual(response.json()['form']['banner']['url'], self.dashboard.banner_url)
        self.assertTrue(self.dashboard.banner_url.startswith(self.path('banner/') + '?v='))
        return self.dashboard.banner_url

    def test_dashboard_and_space_offer_the_same_distinct_banner_files(self):
        space = make_space(user=self.owner, workplace=self.workspace, name='Produkt')
        space_edit = scoped_workplace_app_path(self.workspace, 'space', space.slug + '/edit/')
        presets = self.client.get(self.endpoint(self.path('edit/'))).json()['data']['form']['banner']['presets']
        space_presets = self.client.get(self.endpoint(space_edit)).json()['data']['form']['banner']['presets']
        self.assertEqual(presets, space_presets)
        self.assertEqual(len(presets), 50)
        self.assertEqual([item['key'] for item in presets], list(PRESETS))
        self.assertEqual(len({item['label'] for item in presets}), 50)
        self.assertIn({'key': 'solstice', 'label': 'Przesilenie', 'url': static('img/banners/solstice.webp')}, presets)
        fingerprints = set()
        for item in presets:
            with self.subTest(preset=item['key']):
                path = PRESETS[item['key']][1]
                self.assertEqual(item['url'], static(path))
                source = finders.find(path)
                self.assertIsNotNone(source)
                content = Path(source).read_bytes()
                self.assertEqual(validate_image_bytes(content, 'image/webp'), 'webp')
                fingerprint = hashlib.sha256(content).digest()
                self.assertNotIn(fingerprint, fingerprints)
                fingerprints.add(fingerprint)

    def test_preset_settings_and_detail_leave_other_dashboards_unchanged(self):
        settings = self.client.get(self.endpoint(self.path('edit/'))).json()['data']['form']['banner']
        self.assertEqual((settings['default'], settings['selected']), ('station', ''))
        self.assertEqual(settings['crop'], {'x': 50, 'y': 50, 'zoom': 1})
        self.assertIn('img/marathon/stacja.webp', settings['url'])
        crop = {'x': 67.5, 'y': 23.25, 'zoom': 1.5}
        for key in ('scrum', 'solstice'):
            with self.subTest(preset=key):
                response = self.save(banner_choice=key, banner_x=67.5, banner_y=23.25, banner_zoom=1.5)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['form']['banner']['selected'], key)
                self.assertEqual(response.json()['form']['banner']['crop'], crop)
                unchanged = self.save(description='Aktualizacja').json()['form']['banner']
                self.assertEqual((unchanged['selected'], unchanged['crop']), (key, crop))
                detail = self.client.get(self.endpoint(self.path())).json()['data']['dashboard']
                self.assertEqual(detail['banner_preset'], key)
                self.assertEqual(detail['banner_url'], static(f'img/banners/{key}.webp'))
                self.assertEqual(detail['banner_crop'], crop)
        for path in (self.path(), self.path('edit/')):
            with self.subTest(path=path):
                html = self.client.get(path)
                self.assertContains(html, 'object-position: 67.5% 23.25%')
                self.assertContains(html, 'transform: scale(1.5)')
                self.assertContains(html, 'transform-origin: 67.5% 23.25%')
        default = scoped_workplace_app_path(self.workspace, 'dashboards', 'default/')
        personal = self.client.get(self.endpoint(default)).json()['data']['dashboard']
        self.assertEqual(personal['banner_preset'], '')
        self.assertEqual(personal['banner_url'], settings['url'])
        self.assertEqual(personal['banner_crop'], settings['crop'])

    def test_crop_only_edit_of_default_and_custom_banner_does_not_replace_the_image(self):
        default = self.save(banner_choice='', banner_x=100, banner_y=0, banner_zoom=4).json()['form']['banner']
        self.assertEqual(default['selected'], '')
        self.assertEqual(default['crop'], {'x': 100, 'y': 0, 'zoom': 4})
        url = self.upload(banner_x=15, banner_y=75, banner_zoom=2)
        self.assertEqual(self.dashboard.banner_crop, {'x': 15, 'y': 75, 'zoom': 2})
        with patch.object(self.storage, 'save', wraps=self.storage.save) as store, \
                patch.object(self.storage, 'delete', wraps=self.storage.delete) as delete, \
                self.captureOnCommitCallbacks(execute=True):
            cropped = self.save(banner_y=25.5).json()['form']['banner']
        store.assert_not_called()
        delete.assert_not_called()
        self.assertEqual(cropped['crop'], {'x': 15, 'y': 25.5, 'zoom': 2})
        detail = self.client.get(self.endpoint(self.path())).json()['data']['dashboard']
        self.assertEqual((detail['banner_url'], detail['banner_crop']), (url, cropped['crop']))
        self.assertEqual(b''.join(self.client.get(url).streaming_content), PNG)

    def test_upload_replacement_omission_and_reset(self):
        url = self.upload(banner_zoom=2)
        first = self.dashboard.banner_image.name
        self.assertEqual(self.save().json()['form']['banner']['url'], url)
        detail = self.client.get(self.endpoint(self.path())).json()['data']['dashboard']
        self.assertEqual((detail['banner_preset'], detail['banner_url']), ('custom', url))
        with self.captureOnCommitCallbacks(execute=True):
            self.assertNotEqual(self.upload(), url)
        self.assertFalse(self.storage.exists(first))
        self.assertEqual(self.dashboard.banner_crop, {'x': 50, 'y': 50, 'zoom': 1})
        second = self.dashboard.banner_image.name
        self.assertTrue(self.storage.exists(second))
        self.assertEqual(self.save(banner_choice='custom', banner_zoom=3).status_code, 200)
        with self.captureOnCommitCallbacks(execute=True):
            reset = self.save(banner_choice='').json()['form']['banner']
        self.assertEqual(reset['selected'], '')
        self.assertEqual(reset['crop'], {'x': 50, 'y': 50, 'zoom': 1})
        self.assertIn('img/marathon/stacja.webp', reset['url'])
        self.assertFalse(self.storage.exists(second))
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_concurrent_crop_changes_version_even_on_the_same_image(self):
        initial = self.client.get(self.endpoint(self.path('edit/'))).json()['data']['form']['banner']
        saved = self.save(banner_version=initial['version'], banner_zoom=2).json()['form']['banner']
        self.assertNotEqual(initial['version'], saved['version'])
        self.assertEqual(initial['url'], saved['url'])
        self.assertEqual(self.save(banner_version=initial['version'], banner_zoom=3).status_code, 400)
        self.dashboard.refresh_from_db()
        self.assertEqual((self.dashboard.banner_zoom, self.dashboard.revision), (2, 1))
        self.assertEqual(self.save(banner_version=saved['version'], banner_zoom=3).status_code, 200)

    def test_invalid_choice_or_upload_keeps_last_saved_banner(self):
        self.assertEqual(self.save(banner_choice='marketing').status_code, 200)
        for values in ({'banner_choice': 'unknown'}, {'banner_choice': 'custom'},
                       {'banner_choice': 'custom', 'banner_file': SimpleUploadedFile('baner.png', b'bad')}):
            self.assertEqual(self.save(**values).status_code, 400)
        self.dashboard.refresh_from_db()
        self.assertEqual((self.dashboard.banner_choice, self.dashboard.revision), ('marketing', 1))

    def test_invalid_crop_does_not_replace_upload_or_advance_revision(self):
        url = self.upload(banner_zoom=1.25)
        for key, value in (('banner_x', 'nan'), ('banner_y', '-inf'), ('banner_zoom', 'inf'),
                           ('banner_x', '-1'), ('banner_y', '101'), ('banner_zoom', '0.99'), ('banner_zoom', '4.01')):
            with self.subTest(key=key, value=value):
                response = self.save(banner_choice='scrum', **{key: value})
                self.assertEqual(response.status_code, 400)
                fields = response.json()['data']['form']['fields']
                self.assertTrue(next(field for field in fields if field['name'] == key)['errors'])
        self.dashboard.refresh_from_db()
        self.assertEqual((self.dashboard.banner_url, self.dashboard.revision), (url, 1))
        self.assertEqual(self.dashboard.banner_crop, {'x': 50, 'y': 50, 'zoom': 1.25})

    def test_create_form_does_not_accept_banner_settings(self):
        create = self.endpoint(scoped_workplace_app_path(self.workspace, 'dashboards', 'create/'))
        form = self.client.get(create).json()['data']['modal']['form']
        self.assertNotIn('banner', form)
        response = self.client.post(create, {
            'name': 'Nowy', 'visibility': 'private', 'banner_choice': 'custom',
            'banner_file': SimpleUploadedFile('baner.png', PNG, 'image/png'),
            'banner_x': 20, 'banner_y': 70, 'banner_zoom': 3,
        })
        self.assertEqual(response.status_code, 200)
        created = Dashboard.objects.get(workplace=self.workspace, name='Nowy')
        self.assertEqual(created.banner_choice, '')
        self.assertEqual(created.banner_crop, {'x': 50, 'y': 50, 'zoom': 1})

    def test_delete_removes_private_image_after_commit(self):
        self.upload()
        name = self.dashboard.banner_image.name
        with self.captureOnCommitCallbacks(execute=True):
            self.dashboard.delete()
            self.assertTrue(self.storage.exists(name))
        self.assertFalse(self.storage.exists(name))

    def test_image_read_and_edit_follow_dashboard_permissions_and_workspace(self):
        url = self.upload()
        response = self.client.get(f'/dashboards/{self.dashboard.pk}/banner/', follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b''.join(response.streaming_content), PNG)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertEqual(response['Content-Type'], 'image/png')
        other = scoped_workplace_app_path(self.other, 'dashboards', f'{self.dashboard.pk}/banner/')
        self.assertEqual(self.client.get(other).status_code, 404)
        self.client.force_login(self.viewer)
        self.assertEqual(self.client.get(url).status_code, 404)
        Dashboard.objects.filter(pk=self.dashboard.pk).update(visibility='selected')
        membership = DashboardMembership.objects.create(dashboard=self.dashboard, user=self.viewer)
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.save(banner_choice='scrum').status_code, 403)
        self.assertEqual(self.save(banner_zoom=2).status_code, 403)
        membership.role = DashboardMembership.Role.ADMIN
        membership.save()
        self.assertEqual(self.save(banner_choice='scrum', visibility='workspace').status_code, 200)
        self.dashboard.refresh_from_db()
        self.assertEqual((self.dashboard.banner_choice, self.dashboard.visibility), ('scrum', 'selected'))
