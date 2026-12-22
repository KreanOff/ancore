"""Subtasks open for preview or editing without exposing a full detail page."""
import json
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase

from tasks.models import TaskTag
from workplaces.models import create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from . import test_independent_tasks as fixtures
from .models import SpaceTask, SpaceTaskMembership, WorkItem


class SubtaskNavigationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.IndependentTaskTests.setUpTestData.__func__(cls)
        cls.child = SpaceTask.objects.create(space=cls.space, parent=cls.task, title='Podzadanie', created_by=cls.owner)
        cls.nested = SpaceTask.objects.create(space=cls.space, parent=cls.child, title='Zagnieżdżone podzadanie', created_by=cls.owner)

    login = fixtures.IndependentTaskTests.login
    url = fixtures.IndependentTaskTests.url
    task_url = fixtures.IndependentTaskTests.task_url

    def setUp(self):
        self.login(self.owner)

    def child_url(self, task=None, suffix='', scoped=True):
        task = task or self.child
        path = f'tasks/{task.work_item.key}/{suffix}'
        return self.url(path) if scoped else f'/space/{self.space.slug}/{path}'

    def api(self, scoped=True):
        return scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'

    def assert_parent_url(self, url, view='list'):
        target = urlsplit(url)
        self.assertEqual(target.path, self.task_url())
        self.assertEqual(parse_qs(target.query), {'view': [view], 'q': ['kontekst'], 'tab': ['subtasks']})

    def test_subtask_key_uses_parent_and_child_numbers_and_survives_edits_and_deletions(self):
        self.space.key = 'KK'
        self.space.next_number = 10
        self.space.save(update_fields=['key', 'next_number'])
        parent = SpaceTask.objects.create(space=self.space, title='Plan')
        for i in range(5):
            SpaceTask.objects.create(space=self.space, title=f'Inne zadanie {i}')
        child = SpaceTask.objects.create(space=self.space, title='Etap', parent=parent)
        self.assertEqual(parent.work_item.key, 'KK-10')
        self.assertEqual((child.work_item.key, child.work_item.number, child.work_item.legacy_key), ('KK-10-16', 16, None))
        self.assertEqual(self.client.get(self.url('tasks/KK-16/')).status_code, 404)
        self.assertEqual(self.client.get(self.url('tasks/KK-11-16/')).status_code, 404)
        self.assertContains(self.client.get(self.url('?view=list&q=KK-10-16')), 'Etap')
        self.task.delete()
        child.title = 'Zmieniony etap'
        child.save()
        child.refresh_from_db()
        self.assertEqual(child.work_item.key, 'KK-10-16')
        child.delete()
        sibling = SpaceTask.objects.create(space=self.space, title='Następny etap', parent=parent)
        self.assertEqual(sibling.work_item.key, 'KK-10-17')
        self.assertEqual(SpaceTask.objects.create(space=self.space, title='Następne').work_item.key, 'KK-18')

    def test_key_uses_immediate_parent_for_nested_tasks_and_cannot_be_reassigned(self):
        self.assertEqual(self.child.work_item.key, 'SZ-1-2')
        self.assertEqual(self.nested.work_item.key, 'SZ-2-3')
        self.nested.parent = self.task
        with self.assertRaises(ValidationError):
            self.nested.save(update_fields=['parent'])
        self.child.work_item.legacy_key = 'SZ-99'
        with self.assertRaises(ValidationError):
            self.child.work_item.save(update_fields=['legacy_key'])

    def test_old_subtask_key_resolves_only_for_visible_records_and_returns_current_links(self):
        WorkItem.objects.filter(task=self.child).update(legacy_key='SZ-2')
        attachment = self.child.attachments.create(filename='opis.txt', file_size=4,
                                                   file=SimpleUploadedFile('opis.txt', b'Opis'))
        self.addCleanup(attachment.file.delete, save=False)
        self.assertIn('/tasks/SZ-1-2/', attachment.get_url())
        for scoped in (False, True):
            with self.subTest(scoped=scoped):
                old_url = self.child_url(scoped=scoped).replace('SZ-1-2', 'SZ-2')
                self.assert_parent_url(self.client.get(old_url + '?q=kontekst', follow=True).redirect_chain[-1][0])
                self.assertEqual(self.client.get(old_url + 'edit/', follow=True).status_code, 200)
                response = self.client.get(old_url + f'files/{attachment.pk}/', follow=True)
                self.assertEqual(b''.join(response.streaming_content), b'Opis')
        self.assertContains(self.client.get(self.url('?view=list&q=SZ-2')), 'tasks/SZ-1-2/')
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        self.login(self.member)
        for suffix in ('', 'edit/', f'files/{attachment.pk}/'):
            self.assertEqual(self.client.get(self.url(f'tasks/SZ-2/{suffix}')).status_code, 404)
        self.login(self.owner)
        self.child.delete()
        self.assertEqual(self.client.get(self.url('tasks/SZ-2/')).status_code, 404)

    def test_direct_and_nested_urls_redirect_in_html_and_api_with_context(self):
        for task in [self.child, self.nested]:
            for scoped in [False, True]:
                with self.subTest(task=task.pk, scoped=scoped):
                    url = self.child_url(task, '?view=backlog&tab=history&q=kontekst', scoped)
                    response = self.client.get(url, follow=True)
                    self.assertEqual(response.status_code, 200)
                    self.assert_parent_url(response.redirect_chain[-1][0], 'backlog')
                    self.assertEqual(response.context['task'].pk, self.task.pk)
                    response = self.client.get(self.api(scoped), {'url': url}, follow=True)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(set(response.json()), {'redirect'})
                    self.assert_parent_url(response.json()['redirect'], 'backlog')
        response = self.client.get(self.task_url())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context['task'].pk, self.task.pk)

    def test_subtask_preview_returns_the_selected_child_without_an_edit_form(self):
        self.config.settings['fields'] = [{'key': 'cost', 'label': 'Koszt', 'type': 'number', 'required': False}]
        self.config.save()
        self.nested.work_item.custom_values = {'cost': 0, 'removed': 'Nie pokazuj'}
        self.nested.work_item.save(update_fields=['custom_values'])
        self.nested.tags.add(TaskTag.objects.create(user=self.owner, workplace=self.workspace, space=self.space, name='Etap'))
        self.nested.description = '<p>Opis <strong title="Etap">podzadania</strong></p><img src="stary.png">'
        self.nested.created_by = self.member
        self.nested.reminder_at = self.nested.created_at
        self.nested.visibility, self.nested.private_owner = 'private', self.owner
        self.nested.save()
        for scoped in (False, True):
            with self.subTest(scoped=scoped):
                target = self.child_url(self.nested, '?preview=1', scoped)
                response = self.client.get(self.api(scoped), {'url': target}, follow=True)
                self.assertEqual(response.status_code, 200)
                preview = response.json()
                self.assertEqual(set(preview), {'item', 'description_html', 'tags', 'reminder_at', 'planning_fields',
                                                'created_at', 'completion_date', 'created_by', 'visibility', 'can_edit'})
                self.assertEqual(preview['item']['task_id'], self.nested.pk)
                self.assertEqual(preview['item']['key'], self.nested.work_item.key)
                self.assertTrue(preview['item']['editable'])
                self.assertTrue(preview['can_edit'])
                self.assertEqual(preview['description_html'], '<p>Opis <strong>podzadania</strong></p>')
                self.assertEqual(preview['tags'], ['Etap'])
                self.assertEqual(preview['planning_fields'], [{'name': 'custom_cost', 'label': 'Koszt', 'value': '0'}])
                self.assertEqual(preview['created_by']['name'], self.member.email)
                self.assertEqual(preview['visibility'], 'private')
                self.assertTrue(preview['created_at'])
                self.assertEqual(preview['reminder_at'], preview['created_at'])
                self.assertIsNone(preview['completion_date'])

    def test_subtask_preview_respects_transitions_and_rejects_stale_status(self):
        self.login(self.member)
        target = self.child_url(self.nested, '?preview=1')
        item = self.client.get(self.api(), {'url': target}).json()['item']
        self.assertEqual(urlsplit(item['action_url']).path, self.child_url(self.nested, 'action/'))
        self.assertEqual([stage['key'] for stage in item['transitions']], ['in_progress'])
        endpoint = self.api() + '?' + urlencode({'url': item['action_url']})
        data = {'action': 'status', 'status': 'in_progress', 'source_status': item['status'],
                'source_in_backlog': str(item['in_backlog']).lower()}
        self.assertEqual(self.client.post(endpoint, {**data, 'status': 'closed'}).status_code, 400)
        self.assertEqual(self.client.post(endpoint, {
            **data, 'source_in_backlog': str(not item['in_backlog']).lower(),
        }).status_code, 400)
        self.assertTrue(self.client.post(endpoint, data).json()['saved'])
        current = self.client.get(self.api(), {'url': target}).json()['item']
        self.assertEqual(current['status'], 'in_progress')
        self.assertEqual([stage['key'] for stage in current['transitions']], ['resolved'])
        stale = self.client.post(endpoint, {**data, 'status': 'resolved'})
        self.assertEqual(stale.status_code, 400)
        self.assertTrue(stale.json()['error'])
        self.nested.refresh_from_db()
        self.child.refresh_from_db()
        self.assertEqual(self.nested.status, 'in_progress')
        self.assertEqual(self.nested.activities.get(action='status_changed').actor, self.member)
        self.assertEqual(self.child.status, 'new')

    def test_subtask_preview_rechecks_observer_access_to_a_private_parent(self):
        self.child.visibility, self.child.private_owner = 'private', self.owner
        self.child.save()
        membership = SpaceTaskMembership.objects.create(task=self.child, user=self.member, role='observer')
        self.login(self.member)
        target = self.child_url(self.nested, '?preview=1')
        preview = self.client.get(self.api(), {'url': target}).json()
        self.assertEqual(preview['item']['task_id'], self.nested.pk)
        self.assertFalse(preview['can_edit'])
        self.assertFalse(preview['item']['editable'])
        self.assertEqual(preview['item']['edit_url'], '')
        self.assertEqual(preview['item']['action_url'], '')
        self.assertEqual(preview['description_html'], '')
        endpoint = self.api() + '?' + urlencode({'url': self.child_url(self.nested, 'action/')})
        self.assertEqual(self.client.post(endpoint, {'action': 'status', 'status': 'in_progress'}).status_code, 403)
        self.assertFalse(self.nested.activities.filter(action='status_changed').exists())
        membership.delete()
        self.assertEqual(self.client.get(self.api(), {'url': target}).status_code, 404)

    def test_access_checked_before_redirect_and_deleted_links_stay_missing(self):
        self.child.visibility, self.child.private_owner = 'private', self.owner
        self.child.save()
        self.login(self.member)
        # A public grandchild cannot bypass its private parent.
        for task in [self.child, self.nested]:
            for scoped in [False, True]:
                target = self.child_url(task, scoped=scoped)
                response = self.client.get(target, follow=True)
                self.assertEqual(response.status_code, 404)
                self.assertNotIn('Location', response)
                self.assertEqual(self.client.get(self.api(scoped), {'url': target}, follow=True).status_code, 404)
        SpaceTaskMembership.objects.create(task=self.child, user=self.member, role='observer')
        self.assertEqual(self.client.get(self.child_url(self.nested)).status_code, 302)
        self.assertEqual(self.client.get(self.child_url(suffix='edit/')).status_code, 403)
        self.login(self.owner)
        other = create_workplace_for_user(self.owner, 'Inny Workspace')
        self.assertEqual(self.client.get(self.child_url().replace(self.workspace.slug, other.slug)).status_code, 404)
        stale_url = self.child_url()
        self.child.delete()
        self.assertEqual(self.client.get(stale_url).status_code, 404)

    def test_root_lists_visible_descendants_and_keeps_operation_urls_on_children(self):
        hidden = SpaceTask.objects.create(space=self.space, parent=self.task, title='Prywatne', created_by=self.owner,
                                          visibility='private', private_owner=self.owner)
        SpaceTask.objects.create(space=self.space, parent=hidden, title='Ukryty potomek', created_by=self.owner)
        self.login(self.member)
        response = self.client.get(self.task_url('?tab=subtasks'))
        self.assertEqual(response.context['subtask_count'], 2)
        self.assertContains(response, self.nested.title)
        self.assertNotContains(response, 'Ukryty potomek')
        page = self.client.get(self.api(), {'url': self.task_url('?tab=subtasks')}).json()['data']
        self.assertEqual({item['task_id'] for item in page['children']}, {self.child.pk, self.nested.pk})
        child = next(item for item in page['children'] if item['task_id'] == self.child.pk)
        self.assertEqual(child['key'], 'SZ-1-2')
        self.assertEqual(urlsplit(child['url']).path, self.child_url())
        self.assertEqual(urlsplit(child['edit_url']).path, self.child_url(suffix='edit/'))
        self.assertEqual(urlsplit(child['action_url']).path, self.child_url(suffix='action/'))
        links = re.findall(r'<a\b[^>]*class="(?:work-item-key|tasks-row-title)"[^>]*>', response.content.decode())
        child_links = [link for link in links if f'href="{child["url"]}"' in link]
        self.assertEqual(len(child_links), 2)
        for link in child_links:
            self.assertIn('aria-haspopup="dialog"', link)
            self.assertNotIn('data-work-open', link)

    def test_edit_dialog_and_save_return_to_root_also_from_backlog_and_legacy_urls(self):
        for view in ['list', 'backlog']:
            for scoped in [False, True]:
                for target in [self.child_url(self.nested, 'edit/', scoped),
                               scoped_workplace_app_path(self.workspace, 'spaces', f'items/{self.nested.work_item.pk}/edit/') if scoped
                               else f'/spaces/items/{self.nested.work_item.pk}/edit/']:
                    with self.subTest(view=view, target=target):
                        target += '?' + urlencode({'view': view, 'q': 'kontekst', 'tab': 'subtasks'})
                        response = self.client.get(self.api(scoped), {'url': target}, follow=True)
                        self.assertEqual(response.status_code, 200)
                        self.assert_parent_url(response.json()['data']['return_url'], view)
                        response = self.client.post(self.api(scoped) + '?' + urlencode({'url': target}), {
                            'title': 'Zmienione podzadanie', 'description': 'Zapis w oknie', 'priority': 'high', 'work_type': 'task',
                        })
                        self.assertEqual(response.status_code, 200)
                        self.assert_parent_url(response.json()['redirect'], view)
        self.nested.refresh_from_db()
        self.assertEqual(self.nested.title, 'Zmienione podzadanie')
        self.assertEqual(self.nested.parent_id, self.child.pk)
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Praca w przestrzeni')

    def test_status_and_existing_autosave_write_child_only(self):
        for target in ('in_progress', 'resolved'):
            response = self.client.post(self.api() + '?' + urlencode({'url': self.child_url(suffix='action/')}), {
                'action': 'status', 'status': target, 'return_view': 'list',
            })
            self.assertEqual(response.status_code, 200)
        response = self.client.post(self.api() + '?' + urlencode({'url': self.child_url(suffix='action/')}), {
            'action': 'status', 'status': 'closed', 'return_view': 'list',
        })
        self.assertEqual(response.status_code, 200)
        self.child.refresh_from_db()
        self.assertTrue(self.child.is_completed)
        self.assertIsNotNone(self.child.completion_date)
        preview = self.client.get(self.api(), {'url': self.child_url(suffix='?preview=1')}).json()
        self.assertIsNotNone(preview['completion_date'])
        self.assertEqual(preview['item']['status'], 'closed')
        self.assertTrue(self.child.activities.filter(action='status_changed', actor=self.owner).exists())
        target = self.child_url(suffix='edit/page/')
        response = self.client.post(self.api() + '?' + urlencode({'url': target}), {
            'autosave_fields': json.dumps(['title']), 'title': 'Zapis podzadania',
        })
        self.assertEqual(response.status_code, 200)
        self.child.refresh_from_db()
        self.task.refresh_from_db()
        self.assertEqual(self.child.title, 'Zapis podzadania')
        self.assertEqual(self.task.title, 'Praca w przestrzeni')
        self.assertFalse(self.task.is_completed)

    def test_subtask_edit_accepts_any_configured_stage_and_keeps_modal_field_ids(self):
        target = self.child_url(suffix='edit/')
        endpoint = self.api() + '?' + urlencode({'url': target})
        response = self.client.get(endpoint)
        fields = {field['name']: field for field in response.json()['data']['form']['fields']}
        self.assertIn('status', fields)
        for field in fields.values():
            self.assertTrue(field['id'].startswith(f'subtask-{self.child.work_item.pk}-'), field)
        posted = {'title': 'Zamknięte podzadanie', 'priority': 'medium', 'work_type': 'task', 'status': 'closed'}
        response = self.client.post(endpoint, posted)
        self.assertEqual(response.status_code, 200)
        self.child.refresh_from_db()
        self.assertTrue(self.child.is_completed)
        self.assertIsNotNone(self.child.completion_date)
        self.assertTrue(self.child.activities.filter(action='status_changed', actor=self.owner).exists())
        settings = self.config.settings
        next(status for status in settings['statuses'] if status['key'] == 'closed')['transitions'] = []
        self.config.settings = settings
        self.config.save()
        response = self.client.post(endpoint, {**posted, 'title': 'Nie zapisuj', 'status': 'unknown'})
        self.assertEqual(response.status_code, 400)
        fields = {field['name']: field for field in response.json()['data']['form']['fields']}
        self.assertTrue(fields['status']['errors'])
        self.assertEqual(fields['title']['id'], f'subtask-{self.child.work_item.pk}-title')
        self.child.refresh_from_db()
        self.assertEqual(self.child.title, 'Zamknięte podzadanie')
        self.assertEqual(self.child.status, 'closed')
        response = self.client.post(target, {**posted, 'status': 'in_progress', 'source_status': 'closed'})
        self.assertEqual(response.status_code, 302)
        self.child.refresh_from_db()
        self.assertEqual(self.child.work_item.status, 'in_progress')
        self.assertIsNone(self.child.completion_date)
        self.assertEqual(self.child.activities.filter(action='status_changed').count(), 2)
        self.task.refresh_from_db()
        self.assertEqual(self.task.work_item.status, 'new')
        self.assertFalse(self.task.activities.filter(action='status_changed').exists())
        parent = self.client.get(self.api(), {'url': self.task_url('edit/')}).json()['data']['form']
        self.assertNotIn('status', {field['name'] for field in parent['fields']})

    def test_root_bulk_delete_accepts_nested_selection_and_preserves_access_checks(self):
        protected = SpaceTask.objects.create(space=self.space, parent=self.nested, title='Chronione', created_by=self.owner,
                                             visibility='private', private_owner=self.owner)
        self.login(self.member)
        target = self.task_url('?tab=subtasks')
        self.assertEqual(self.client.post(target, {'action': 'delete_subtasks', 'subtask_ids': [protected.pk]}).status_code, 404)
        self.assertEqual(self.client.post(target, {'action': 'delete_subtasks', 'subtask_ids': [self.nested.pk]}).status_code, 403)
        self.assertTrue(SpaceTask.objects.filter(pk=self.nested.pk).exists())
        self.login(self.owner)
        self.assertEqual(self.client.post(target, {'action': 'delete_subtasks', 'subtask_ids': [self.task.pk]}).status_code, 404)
        response = self.client.post(target, {'action': 'delete_subtasks', 'subtask_ids': [self.nested.pk]})
        self.assertEqual(response.status_code, 302)
        self.assertTrue(SpaceTask.objects.filter(pk=self.child.pk).exists())
        self.assertFalse(SpaceTask.objects.filter(pk__in=[self.nested.pk, protected.pk]).exists())
