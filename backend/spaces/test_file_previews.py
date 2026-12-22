from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, RequestFactory, TestCase

from workplaces.models import create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from . import test_independent_tasks as fixtures
from .frontend import activity_payload
from .models import SpaceTask, SpaceTaskFile, SpaceTaskMembership
from .task_views import task_lists


class TaskFilePreviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.IndependentTaskTests.setUpTestData.__func__(cls)

    login = fixtures.IndependentTaskTests.login
    url = fixtures.IndependentTaskTests.url
    task_url = fixtures.IndependentTaskTests.task_url

    def setUp(self):
        root = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(SpaceTaskFile._meta.get_field('file'), 'storage', FileSystemStorage(root)))
        self.login(self.owner)

    def attachment(self, name, data, *, activity=None):
        return self.task.attachments.create(
            filename=name, file_size=len(data), file=SimpleUploadedFile(name, data), activity=activity,
        )

    def test_comment_links_load_in_two_queries_regardless_of_attachment_count(self):
        request = RequestFactory().get(self.task_url())
        request.user, request.workplace = self.observer, self.workspace
        task = SpaceTask.objects.select_related('space__workplace', 'space__configuration', 'work_item').get(pk=self.task.pk)
        expected = {}
        for count in (1, 10):
            with self.subTest(count=count):
                for index in range(len(expected), count):
                    comment = self.task.activities.create(kind='comment', actor=self.owner)
                    file = self.attachment(f'plik-{index}.txt', b'Tekst', activity=comment)
                    expected[comment.pk] = self.task_url(f'files/{file.pk}/')
                comments = task_lists(request, task)['comments']
                with self.assertNumQueries(2):
                    rows = [activity_payload(comment) for comment in comments]
                self.assertEqual({row['id']: row['files'][0]['url'] for row in rows}, expected)

    def test_task_and_comment_expose_separate_preview_and_download_links_to_observer(self):
        note = self.attachment('opis.txt', 'Zażółć <b>tekst</b>'.encode())
        comment = self.task.activities.create(kind='comment', actor=self.owner, message='Tabela')
        table = self.attachment('dane.csv', b'a,b\n1,2', activity=comment)
        self.login(self.observer)
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        data = self.client.get(api, {'url': self.task_url()}).json()['data']
        self.assertFalse(data['can_edit'])
        for item, file in [(data['files'][0], note), (data['comments'][0]['files'][0], table)]:
            self.assertEqual(item['url'], file.get_url())
            self.assertEqual(item['preview_url'], file.get_url() + 'preview/')
            self.assertNotIn('preview', item)
        response = self.client.get(data['files'][0]['preview_url'])
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertEqual(response.json()['preview']['text'], 'Zażółć <b>tekst</b>')
        preview = self.client.get(data['comments'][0]['files'][0]['preview_url']).json()['preview']
        self.assertEqual(preview['kind'], 'sheets')
        self.assertEqual(preview['sheets'][0]['rows'][1]['cells'], ['1', '2'])

    def test_api_loads_preview_on_demand_and_direct_html_escapes_text(self):
        file = self.attachment('plan.txt', b'<b>Plan</b>')
        url = file.get_url() + 'preview/'
        for api in ('/api/v1/page/', scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')):
            result = self.client.get(api, {'url': url})
            self.assertEqual(result.json()['preview']['text'], '<b>Plan</b>')
            self.assertEqual(result.json()['content_url'], '')
            self.assertEqual(self.client.get(api, {'url': file.get_url() + 'content/'}).status_code, 404)
        task = self.client.get(self.task_url())
        self.assertContains(task, f'href="{url}"')
        self.assertNotContains(task, '&lt;b&gt;Plan&lt;/b&gt;')
        html = self.client.get(url, headers={'Accept': 'text/html'})
        self.assertContains(html, '&lt;b&gt;Plan&lt;/b&gt;')
        self.assertNotContains(html, '<b>Plan</b>')
        self.assertContains(html, f'href="{file.get_url()}"')
        self.assertNotContains(html, 'Edytuj dane')
        self.assertEqual(html['Cache-Control'], 'private, no-store')

    def test_inline_images_and_pdf_are_private_and_keep_original_download_behavior(self):
        comment = self.task.activities.create(kind='comment', actor=self.owner)
        for name, content, mime, kind, activity, disposition in [
            ('plan.pdf', b'%PDF-1.4\n%%EOF', 'application/pdf', 'pdf', None, 'attachment'),
            ('foto.PNG', b'\x89PNG\r\n\x1a\n', 'image/png', 'image', None, 'attachment'),
            ('rysunek.gif', b'GIF89a', 'image/gif', 'image', comment, 'inline'),
        ]:
            file = self.attachment(name, content, activity=activity)
            for base in (f'/space/{self.space.slug}/tasks/{self.key}/files/{file.pk}/', file.get_url()):
                with self.subTest(base=base):
                    payload = self.client.get(base + 'preview/', follow=True).json()
                    self.assertEqual(payload['preview']['kind'], kind)
                    self.assertEqual(payload['content_url'], file.get_url() + 'content/')
                    response = self.client.get(base + 'content/', follow=True)
                    self.assertEqual(response['Content-Type'], mime)
                    self.assertTrue(response['Content-Disposition'].startswith('inline;'))
                    self.assertEqual(response['X-Frame-Options'], 'SAMEORIGIN')
                    self.assertEqual(response['X-Content-Type-Options'], 'nosniff')
                    self.assertEqual(response['Cache-Control'], 'private, no-store')
                    self.assertIn('sandbox', response['Content-Security-Policy'])
                    self.assertEqual(b''.join(response.streaming_content), content)
            download = self.client.get(file.get_url())
            self.assertTrue(download['Content-Disposition'].startswith(disposition + ';'))
            self.assertEqual(b''.join(download.streaming_content), content)

    def test_non_inline_formats_bad_signatures_and_missing_files(self):
        for name, kind in [('opis.txt', 'text'), ('stary.doc', 'unsupported'), ('blad.pdf', 'error'),
                           ('blad.png', 'error'), ('brak.pdf', 'unavailable')]:
            with self.subTest(name=name):
                file = self.attachment(name, b'<html/>')
                if kind == 'unavailable':
                    file.file.storage.delete(file.file.name)
                preview = self.client.get(file.get_url() + 'preview/').json()['preview']
                self.assertEqual(preview['kind'], kind)
                self.assertEqual(self.client.get(file.get_url() + 'content/').status_code, 404)

    def test_preview_and_content_require_login_get_correct_workspace_and_task(self):
        file = self.attachment('plan.pdf', b'%PDF-1.4')
        other_workspace = create_workplace_for_user(self.owner, 'Inny Workspace')
        other_task = SpaceTask.objects.create(space=self.space, title='Drugie zadanie', created_by=self.owner)
        for suffix in ('preview/', 'content/'):
            url = file.get_url() + suffix
            self.assertEqual(Client().get(url).status_code, 302)
            self.assertEqual(self.client.post(url).status_code, 405)
            self.assertEqual(self.client.get(url.replace(self.workspace.slug, other_workspace.slug)).status_code, 404)
            self.assertEqual(self.client.get(url.replace(self.key, other_task.work_item.key)).status_code, 404)

    def test_private_task_access_is_rechecked_when_opening_content(self):
        self.task.visibility, self.task.private_owner, self.task.assignee = 'private', self.owner, self.member
        self.task.save()
        comment = self.task.activities.create(kind='comment', actor=self.owner)
        file = self.attachment('plan.pdf', b'%PDF-1.4', activity=comment)
        self.login(self.member)
        preview_url = file.get_url() + 'preview/'
        self.assertEqual(self.client.get(preview_url).status_code, 404)
        grant = SpaceTaskMembership.objects.create(task=self.task, user=self.member, role='observer')
        content_url = self.client.get(preview_url).json()['content_url']
        self.assertEqual(b''.join(self.client.get(content_url).streaming_content), b'%PDF-1.4')
        grant.delete()
        self.assertEqual(self.client.get(preview_url).status_code, 404)
        self.assertEqual(self.client.get(content_url).status_code, 404)
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        self.assertEqual(self.client.get(api, {'url': preview_url}).status_code, 404)
