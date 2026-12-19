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

    def upload(self, content=PNG, **crop):
        return self.edit(banner_choice='custom', banner_file=SimpleUploadedFile('cover.png', content, 'image/png'), **crop)

    def test_preset_visible_in_settings_and_all_header_payloads_without_changing_template(self):
        create = scoped_workplace_app_path(self.workspace, 'spaces', 'create/')
        self.assertNotIn('banner', self.client.get(self.api, {'url': create}).json()['data']['form'])
        initial = self.client.get(self.api, {'url': self.base + 'edit/'}).json()['data']['form']['banner']
        self.assertEqual(initial['selected'], '')
        self.assertEqual(initial['crop'], {'x': 50, 'y': 50, 'zoom': 1})
        self.assertEqual(len({preset['key'] for preset in initial['presets']}), 50)
        self.assertEqual(initial['max_size'], 5 * 1024 * 1024)
        self.assertEqual(initial['url'], static('img/banners/tasks.webp'))
        crop = {'x': 12.5, 'y': 81.25, 'zoom': 1.75}
        for key in ('scrum', 'solstice'):
            with self.subTest(preset=key):
                saved = self.edit(banner_choice=key, banner_x=12.5, banner_y=81.25, banner_zoom=1.75).json()
                self.assertEqual(saved['redirect'], self.base)
                self.assertEqual(saved['form']['banner']['selected'], key)
                self.assertEqual(saved['form']['banner']['crop'], crop)
                unchanged = self.edit(description='Nowy opis').json()['form']['banner']
                self.assertEqual((unchanged['selected'], unchanged['crop']), (key, crop))
                self.space.refresh_from_db()
                self.assertEqual(self.space.template, 'tasks')
                self.assertEqual(self.space.banner_preset, key)
                self.assertEqual(self.space.banner_crop, crop)
                for view in ('overview', 'list', 'tags', 'documents'):
                    with self.subTest(view=view):
                        header = self.client.get(self.api, {'url': self.base + '?view=' + view}).json()['data']['space']
                        self.assertEqual(header['banner_preset'], key)
                        self.assertEqual(header['banner_url'], static(f'img/banners/{key}.webp'))
                        self.assertEqual(header['banner_crop'], crop)
        for path in (self.base, self.base + 'edit/'):
            with self.subTest(path=path):
                html = self.client.get(path)
                self.assertContains(html, 'object-position: 12.5% 81.25%')
                self.assertContains(html, 'transform: scale(1.75)')
                self.assertContains(html, 'transform-origin: 12.5% 81.25%')
        response = self.client.post(f'/spaces/{self.space.pk}/edit/', {
            'name': self.space.name, 'visibility': 'private', 'banner_choice': '',
        }, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        self.space.refresh_from_db()
        self.assertEqual(self.space.banner_url, initial['url'])
        self.assertEqual(self.space.banner_crop, initial['crop'])

    def test_default_can_be_cropped_and_legacy_source_change_centers_the_new_banner(self):
        banner = self.edit(banner_choice='', banner_x=0, banner_y=100, banner_zoom=4).json()['form']['banner']
        self.assertEqual(banner['selected'], '')
        self.assertEqual(banner['crop'], {'x': 0, 'y': 100, 'zoom': 4})
        shifted = self.edit(banner_x=25).json()['form']['banner']
        self.assertEqual(shifted['crop'], {'x': 25, 'y': 100, 'zoom': 4})
        self.assertEqual(shifted['url'], banner['url'])
        centered = self.edit(banner_choice='scrum').json()['form']['banner']
        self.assertEqual(centered['crop'], {'x': 50, 'y': 50, 'zoom': 1})

    def test_crop_only_edit_keeps_uploaded_bytes_and_url(self):
        uploaded = self.upload(banner_x=20, banner_y=15, banner_zoom=1.5).json()['form']['banner']
        self.assertEqual(uploaded['crop'], {'x': 20, 'y': 15, 'zoom': 1.5})
        with self.captureOnCommitCallbacks(execute=True):
            updated = self.edit(banner_choice='custom', banner_x=100, banner_y=0, banner_zoom=2.5).json()['form']['banner']
        self.space.refresh_from_db()
        self.assertEqual(self.space.banner_crop, {'x': 100, 'y': 0, 'zoom': 2.5})
        self.assertEqual(updated['crop'], self.space.banner_crop)
        self.assertEqual(self.space.banner_url, uploaded['url'])
        self.assertEqual(Path(self.space.banner_image.path).read_bytes(), PNG)

    def test_crop_of_concurrently_replaced_upload_cannot_modify_new_banner(self):
        uploaded = self.upload()
        self.assertEqual(uploaded.status_code, 200)
        version = uploaded.json()['form']['banner']['version']
        stale = Space.objects.get(pk=self.space.pk)
        self.assertEqual(self.edit(banner_choice='scrum', banner_zoom=1.5).status_code, 400)
        self.assertEqual(self.edit(banner_version=version, banner_choice='scrum', banner_zoom=1.5).status_code, 200)
        # Only the initial lookup is stale. The locked row holds the new preset.
        with patch('spaces.views.space_object', return_value=stale):
            for selection in ({}, {'banner_choice': 'custom'}):
                with self.subTest(selection=selection):
                    response = self.edit(banner_zoom=3, **selection)
                    self.assertEqual(response.status_code, 400)
                    fields = response.json()['data']['form']['fields']
                    self.assertTrue(next(field for field in fields if field['name'] == 'banner_choice')['errors'])
        self.space.refresh_from_db()
        self.assertEqual((self.space.banner_choice, self.space.banner_zoom), ('scrum', 1.5))

    def test_stale_crop_cannot_modify_another_upload_from_a_later_request(self):
        first = self.upload().json()['form']['banner']
        second = self.upload(banner_version=first['version'], banner_zoom=2).json()['form']['banner']
        self.assertNotEqual(first['version'], second['version'])
        result = self.edit(banner_version=first['version'], banner_choice='custom', banner_zoom=3)
        self.assertEqual(result.status_code, 400)
        self.space.refresh_from_db()
        self.assertEqual((self.space.banner_url, self.space.banner_zoom), (second['url'], 2))
        current = self.edit(banner_version=second['version'], banner_zoom=3)
        self.assertEqual(current.status_code, 200)

    def test_invalid_crop_rejects_all_settings_before_writing_files(self):
        self.assertEqual(self.edit(banner_choice='scrum', banner_zoom=2).status_code, 200)
        for x, y, zoom in (('-0.01', '100.01', '0.99'), ('100.01', '-0.01', '4.01'), ('nan', 'inf', '1e309')):
            with self.subTest(x=x, y=y, zoom=zoom):
                response = self.edit(
                    name='Zmiana', banner_file=SimpleUploadedFile('cover.png', PNG, 'image/png'),
                    banner_x=x, banner_y=y, banner_zoom=zoom,
                )
                self.assertEqual(response.status_code, 400)
                fields = response.json()['data']['form']['fields']
                self.assertEqual({field['name'] for field in fields if field['errors']},
                                 {'banner_x', 'banner_y', 'banner_zoom'})
        self.space.refresh_from_db()
        self.assertEqual((self.space.name, self.space.banner_choice), ('Produkt', 'scrum'))
        self.assertEqual(self.space.banner_crop, {'x': 50, 'y': 50, 'zoom': 2})
        self.assertFalse(list(self.root.rglob('*.png')))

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
        self.assertEqual(self.edit(banner_zoom=2).status_code, 403)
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
