import tempfile
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from django.contrib.auth import get_user_model
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.templatetags.static import static
from django.test import TestCase

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import Space, SpaceMembership
from .test_avatars import PNG
from .testing import make_space


class SpaceBannerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='banner-owner', email='banner-owner@example.test')
        cls.observer = users.create_user(username='banner-reader', email='banner-reader@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Praca')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.observer, role='member')
        cls.space = make_space(
            user=cls.owner, workplace=cls.workspace, name='Produkt', key='PRO',
            visibility='private', private_owner=cls.owner,
        )
        SpaceMembership.objects.create(space=cls.space, user=cls.observer, role='observer')
        cls.base = scoped_workplace_app_path(cls.workspace, 'space', cls.space.slug + '/')
        cls.api = scoped_workplace_app_path(cls.workspace, 'api', 'v1/page/')

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(Space._meta.get_field('banner_image'), 'storage', FileSystemStorage(location=self.root)))
        self.client.force_login(self.owner)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def edit(self, **values):
        return self.client.post(
            self.api, {'name': self.space.name, 'visibility': self.space.visibility, **values},
            query_params={'url': self.base + 'edit/'},
        )

    def upload(self, content=PNG):
        return self.edit(banner_choice='custom', banner_file=SimpleUploadedFile('cover.png', content, 'image/png'))

    def test_preset_visible_in_settings_and_all_header_payloads_without_changing_template(self):
        create = scoped_workplace_app_path(self.workspace, 'spaces', 'create/')
        self.assertNotIn('banner', self.client.get(self.api, {'url': create}).json()['data']['form'])
        initial = self.client.get(self.api, {'url': self.base + 'edit/'}).json()['data']['form']['banner']
        self.assertEqual(initial['selected'], '')
        self.assertEqual(len({preset['key'] for preset in initial['presets']}), 50)
        self.assertEqual(initial['max_size'], 5 * 1024 * 1024)
        self.assertEqual(initial['url'], static('img/banners/tasks.webp'))
        for key in ('scrum', 'solstice'):
            with self.subTest(preset=key):
                saved = self.edit(banner_choice=key).json()
                self.assertEqual(saved['redirect'], self.base)
                self.assertEqual(saved['form']['banner']['selected'], key)
                self.assertEqual(self.edit(description='Nowy opis').json()['form']['banner']['selected'], key)
                self.space.refresh_from_db()
                self.assertEqual(self.space.template, 'tasks')
                self.assertEqual(self.space.banner_preset, key)
                for view in ('overview', 'list', 'tags', 'documents'):
                    with self.subTest(view=view):
                        header = self.client.get(self.api, {'url': self.base + '?view=' + view}).json()['data']['space']
                        self.assertEqual(header['banner_preset'], key)
                        self.assertEqual(header['banner_url'], static(f'img/banners/{key}.webp'))
        response = self.client.post(f'/spaces/{self.space.pk}/edit/', {
            'name': self.space.name, 'visibility': 'private', 'banner_choice': '',
        }, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        self.space.refresh_from_db()
        self.assertEqual(self.space.banner_url, initial['url'])

    def test_invalid_choices_and_files_change_neither_banner_nor_other_fields(self):
        self.edit(banner_choice='marketing')
        self.assertEqual(self.edit(name='Zmiana', banner_choice='../not-allowed').status_code, 400)
        self.assertEqual(self.edit(banner_choice='custom').status_code, 400)
        self.assertEqual(self.upload(b'not an image').status_code, 400)
        self.assertEqual(self.upload(PNG + bytes(5 * 1024 * 1024)).status_code, 400)
        self.space.refresh_from_db()
        self.assertEqual(self.space.name, 'Produkt')
        self.assertEqual(self.space.banner_preset, 'marketing')
        self.assertFalse(self.space.banner_image)

    def test_upload_and_private_file_access_follow_space_roles(self):
        self.assertEqual(self.client.get(self.base + 'banner/').status_code, 404)
        banner = self.upload().json()['form']['banner']
        self.assertEqual(banner['selected'], 'custom')
        url = banner['url']
        self.assertEqual(urlsplit(url).path, self.base + 'banner/')
        self.assertEqual(self.edit(description='Edycja').json()['form']['banner']['url'], url)
        self.assertEqual(self.client.post(url).status_code, 405)
        other_workspace = create_workplace_for_user(self.owner, 'Inne miejsce pracy')
        other_url = scoped_workplace_app_path(other_workspace, 'spaces', f'{self.space.pk}/banner/')
        self.assertEqual(self.client.get(other_url).status_code, 404)
        self.client.force_login(self.observer)
        self.assertEqual(self.edit(banner_choice='scrum').status_code, 403)
        for path in (url, f'/spaces/{self.space.pk}/banner/'):
            response = self.client.get(path, follow=True)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response['Cache-Control'], 'private, no-store')
            self.assertEqual(response['X-Content-Type-Options'], 'nosniff')
            self.assertEqual(b''.join(response.streaming_content), PNG)
        SpaceMembership.objects.filter(space=self.space, user=self.observer).delete()
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.edit(banner_choice='scrum').status_code, 404)

    def test_replacement_reset_and_failed_save_manage_private_files(self):
        first_url = self.upload().json()['form']['banner']['url']
        self.space.refresh_from_db()
        first = Path(self.space.banner_image.path)
        with patch.object(Space, 'save', side_effect=RuntimeError('save failed')):
            with self.assertRaises(RuntimeError):
                self.upload()
        self.assertEqual(list(self.root.rglob('*.png')), [first])
        with self.captureOnCommitCallbacks(execute=True):
            second_url = self.upload().json()['form']['banner']['url']
            self.assertTrue(first.exists())
        self.assertNotEqual(first_url, second_url)
        self.assertFalse(first.exists())
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.edit(banner_choice='').json()['form']['banner']['selected'], '')
        self.assertFalse(list(self.root.rglob('*.png')))
        self.assertEqual(self.client.get(second_url).status_code, 404)

    def test_deleting_space_removes_upload_after_commit(self):
        self.assertEqual(self.upload().status_code, 200)
        self.space.refresh_from_db()
        image = Path(self.space.banner_image.path)
        with self.captureOnCommitCallbacks(execute=True):
            self.space.delete()
            self.assertTrue(image.exists())
        self.assertFalse(image.exists())
