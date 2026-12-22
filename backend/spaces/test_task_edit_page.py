import json
from datetime import datetime
from urllib.parse import parse_qs, urlencode, urlsplit
from zoneinfo import ZoneInfo

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from workplaces.services import scoped_workplace_app_path
from . import test_independent_tasks as fixtures
from .models import SpaceTask


class TaskEditPageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.IndependentTaskTests.setUpTestData.__func__(cls)

    login = fixtures.IndependentTaskTests.login
    url = fixtures.IndependentTaskTests.url
    task_url = fixtures.IndependentTaskTests.task_url

    def setUp(self):
        self.login(self.owner)

    def endpoint(self, target, suffix='page', scoped=True):
        path = f'v1/{suffix}/'
        base = scoped_workplace_app_path(self.workspace, 'api', path) if scoped else f'/api/{path}'
        return base + '?' + urlencode({'url': target})

    def test_preview_renders_task_properties_as_values_and_rejects_property_posts(self):
        self.task.description = '<p>Opis <strong title="Historyczny">zadania</strong></p><img src="stary.png">'
        self.task.save()
        preview = self.task_url()
        data = self.client.get(self.endpoint(preview)).json()['data']
        self.assertNotIn('form', data)
        self.assertEqual(data['description_html'], '<p>Opis <strong>zadania</strong></p>')
        self.assertEqual(data['item']['status'], 'new')
        html = self.client.get(preview)
        self.assertContains(html, '<p>Opis <strong>zadania</strong></p>', html=True)
        for field in ('title', 'description', 'priority', 'due_at'):
            self.assertNotContains(html, f'name="{field}"')

        payload = {'title': 'Niedozwolony tytuł', 'status': 'in_progress', 'priority': 'high'}
        for target in (preview, self.endpoint(preview)):
            for values in (payload, {**payload, 'action': 'save'}):
                self.assertEqual(self.client.post(target, values).status_code, 404)
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Praca w przestrzeni')
        self.assertEqual(self.task.priority, 'medium')
        self.assertEqual(self.task.work_item.status, 'new')

    def test_preview_stage_updates_workflow_only_and_keeps_context(self):
        self.login(self.member)
        preview = self.task_url('?view=board&tab=history&q=Zadanie')
        api = self.endpoint(preview)
        for source, target in (('new', 'in_progress'), ('in_progress', 'resolved'),
                               ('resolved', 'closed'), ('closed', 'reopened')):
            with self.subTest(target=target):
                values = {
                    'action': 'status', 'status': target, 'source_status': source, 'source_in_backlog': 'false',
                    'title': 'Niedozwolony tytuł', 'priority': 'high', 'visibility': 'private',
                }
                if target == 'in_progress':
                    response = self.client.post(preview, values)
                    self.assertRedirects(response, preview, fetch_redirect_response=False)
                else:
                    response = self.client.post(api, values)
                    self.assertEqual(response.status_code, 200, response.content)
                    self.assertEqual(response.json()['redirect'], preview)
                self.task.refresh_from_db()
                self.assertEqual(self.task.work_item.status, target)
                self.assertEqual(self.task.is_completed, target == 'closed')
                self.assertEqual(self.task.completion_date is not None, target == 'closed')
                self.assertEqual((self.task.title, self.task.priority, self.task.visibility),
                                 ('Praca w przestrzeni', 'medium', 'public'))
        self.assertEqual(self.task.activities.filter(action='status_changed', actor=self.member).count(), 4)
        self.assertFalse(self.task.activities.filter(action='updated').exists())

    def test_preview_stage_rejects_stale_or_invalid_requests(self):
        preview = self.task_url('?view=board&tab=history')
        api = self.endpoint(preview)
        values = {'action': 'status', 'status': 'in_progress', 'source_status': 'new', 'source_in_backlog': 'false'}
        for updates, expected in (
            ({'source_status': 'resolved'}, 'Zadanie zmieniło status'),
            ({'source_in_backlog': 'true'}, 'Zadanie zmieniło miejsce planowania'),
            ({'status': 'closed'}, 'To przejście statusu nie jest dozwolone'),
        ):
            with self.subTest(updates=updates):
                response = self.client.post(api, {**values, **updates})
                self.assertEqual(response.status_code, 400, response.content)
                self.assertIn(expected, response.json()['message'])
                self.assertEqual(response.json()['data']['item']['status'], 'new')
                self.assertContains(self.client.post(preview, {**values, **updates}), expected, status_code=400)
        self.task.refresh_from_db()
        self.assertEqual(self.task.work_item.status, 'new')
        self.assertFalse(self.task.activities.filter(action='status_changed').exists())

    def test_details_link_opens_a_page_with_prefilled_fields_and_a_contextual_return(self):
        params = {'view': 'board', 'tab': 'history', 'q': 'Praca'}
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                detail_path = self.task_url() if scoped else f'/space/{self.space.slug}/tasks/{self.key}/'
                detail_response = self.client.get(
                    self.endpoint(detail_path + '?' + urlencode(params), scoped=scoped), follow=True,
                )
                self.assertEqual(detail_response.status_code, 200, detail_response.content)
                detail = detail_response.json()['data']
                edit_url = detail['edit_page_url']
                self.assertEqual(urlsplit(edit_url).path, self.task_url('edit/page/'))
                self.assertEqual(parse_qs(urlsplit(edit_url).query), {name: [value] for name, value in params.items()})

                edit_path = detail_path + 'edit/page/?' + urlencode(params)
                response = self.client.get(self.endpoint(edit_path, suffix='navigation', scoped=scoped), follow=True)
                self.assertEqual(response.status_code, 200, response.content)
                page = response.json()['page']
                self.assertEqual(page['type'], 'space-task-edit')
                self.assertEqual(page['data']['action'], edit_path)
                self.assertEqual(urlsplit(page['data']['return_url']).path, self.task_url())
                self.assertEqual(parse_qs(urlsplit(page['data']['return_url']).query), {name: [value] for name, value in params.items()})
                fields = {field['name']: field for field in page['data']['form']['fields']}
                self.assertEqual(fields['title']['value'], self.task.title)
                self.assertEqual([choice['value'] for choice in fields['status']['choices']],
                                 [stage['key'] for stage in self.space.statuses])
                self.assertEqual(fields['status']['value'], ['new'])
                self.assertEqual(fields['sprint']['choices'][0]['label'], 'Brak sprintu')
                self.assertEqual(fields['epic']['choices'][0]['label'], 'Brak epika')

                html = self.client.get(edit_path, follow=True)
                self.assertContains(html, f'Edytuj zadanie {self.key}')
                self.assertContains(html, 'name="title"')
                self.assertContains(html, 'value="closed"')
                self.assertContains(html, 'type="submit"')

    def test_scoped_api_save_allows_a_custom_stage_without_a_transition_and_records_actor(self):
        self.config.settings['statuses'].append({
            'key': 'review', 'label': 'Weryfikacja', 'category': 'in_progress',
            'flow_stage': 'active', 'transitions': [],
        })
        self.config.save(update_fields=['settings'])
        self.login(self.member)
        edit_target = self.task_url('edit/page/?view=board&tab=history')
        response = self.client.post(self.endpoint(edit_target), {
            'autosave_fields': json.dumps(['title', 'status', 'priority', 'visibility']),
            'title': 'Zaktualizowane zadanie',
            'status': 'review',
            'source_status': 'new',
            'source_in_backlog': 'false',
            'priority': 'high',
            'visibility': 'private',
        })
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['redirect'], self.task_url('?view=board&tab=history'))
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Zaktualizowane zadanie')
        self.assertEqual(self.task.priority, 'high')
        self.assertEqual(self.task.visibility, 'public')
        self.assertEqual(self.task.work_item.status, 'review')
        self.assertEqual(self.task.status, 'in_progress')
        self.assertIsNotNone(self.task.work_item.flow_started_at)
        for action in ('status_changed', 'updated'):
            self.assertTrue(self.task.activities.filter(action=action, actor=self.member).exists())
        event = self.task.activities.get(action='status_changed')
        self.assertEqual((event.metadata['old_status'], event.metadata['new_status']), ('new', 'review'))
        self.assertEqual(event.metadata['to_label'], 'Weryfikacja')

        rejected = self.client.post(self.endpoint(edit_target), {
            'autosave_fields': json.dumps(['title', 'status']),
            'title': 'Odrzucony tytuł',
            'status': 'unknown',
            'source_status': 'review',
            'source_in_backlog': 'false',
        })
        self.assertEqual(rejected.status_code, 400, rejected.content)
        fields = {field['name']: field for field in rejected.json()['data']['form']['fields']}
        self.assertEqual(fields['title']['value'], 'Odrzucony tytuł')
        self.assertTrue(fields['status']['errors'])
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Zaktualizowane zadanie')
        self.assertEqual(self.task.work_item.status, 'review')
        self.assertEqual(self.task.activities.filter(action='status_changed').count(), 1)

    @override_settings(TIME_ZONE='Europe/Warsaw')
    def test_native_save_preserves_the_exact_unchanged_dates_in_a_repeated_hour(self):
        self.task.due_at = datetime(2026, 10, 25, 2, 15, 42, 876543, tzinfo=ZoneInfo('Europe/Warsaw'), fold=1)
        self.task.save()
        edit_target = self.task_url('edit/page/?view=timeline')
        data = {
            'title': 'Zapis z formularza',
            'status': 'new',
            'source_status': 'new',
            'source_in_backlog': 'false',
            'priority': 'medium',
            'work_type': 'task',
            'due_at': '2026-10-25T02:15',
        }
        rejected = self.client.post(edit_target, {**data, 'title': ''})
        self.assertContains(rejected, 'value="2026-10-25T02:15"', status_code=400)
        original_due_at = self.task.due_at
        response = self.client.post(edit_target, data)
        self.assertRedirects(response, self.task_url('?view=timeline'), fetch_redirect_response=False)
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, data['title'])
        self.assertEqual(self.task.due_at.timestamp(), original_due_at.timestamp())

    def test_direct_and_api_edit_are_unavailable_to_observers_and_hidden_tasks(self):
        self.login(self.observer)
        preview = self.task_url()
        detail = self.client.get(self.endpoint(preview)).json()['data']
        self.assertFalse(detail['edit_page_url'])
        for target in (preview, self.endpoint(preview)):
            self.assertEqual(self.client.post(target, {
                'action': 'attachment', 'files': SimpleUploadedFile('notatka.txt', b'Zalacznik'),
            }).status_code, 403)
            self.assertEqual(self.client.post(target, {
                'action': 'status', 'status': 'in_progress', 'source_status': 'new', 'source_in_backlog': 'false',
            }).status_code, 403)
        self.assertFalse(self.task.attachments.exists())

        edit_target = self.task_url('edit/page/')
        values = {'title': 'Niedozwolony tytuł'}
        for url in (edit_target, self.endpoint(edit_target)):
            self.assertEqual(self.client.get(url).status_code, 403)
            self.assertEqual(self.client.post(url, values).status_code, 403)

        private = SpaceTask.objects.create(space=self.space, title='Prywatne', created_by=self.owner,
                                           visibility='private', private_owner=self.owner)
        edit_target = self.url(f'tasks/{private.work_item.key}/edit/page/')
        for url in (edit_target, self.endpoint(edit_target)):
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertEqual(self.client.post(url, values).status_code, 404)
