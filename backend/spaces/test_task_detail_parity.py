"""Behavior behind the shared issue UI, scoped entirely to SpaceTask."""
import json
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from dashboard.notification_service import notification_filters, notification_page, notification_sources, change_notification_state
from . import test_independent_tasks as fixtures
from .models import SpaceTask, SpaceTaskWorkLog, SpaceTaskMembership, SpaceTaskReminder


class DetailParityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        fixtures.IndependentTaskTests.setUpTestData.__func__(cls)

    login = fixtures.IndependentTaskTests.login
    url = fixtures.IndependentTaskTests.url
    task_url = fixtures.IndependentTaskTests.task_url
    data = fixtures.IndependentTaskTests.data

    def setUp(self):
        self.login(self.owner)

    def log_data(self, action='add_work_log', **extra):
        return {'action': action, 'worklog-calculation_mode': 'duration', 'worklog-hours': '1', 'worklog-minutes': '15', 'worklog-description': 'Wykonana praca', **extra}

    def test_all_tabs_use_shared_components_and_sidebar_fields(self):
        for tab in ['main', 'subtasks', 'work-log', 'members', 'history']:
            response = self.client.get(self.task_url('?tab=' + tab))
            self.assertContains(response, 'role="tabpanel"')
            self.assertContains(response, 'data-task-tab="' + tab + '"')
            self.assertContains(response, 'Kategoria')
            self.assertContains(response, 'Grupa')
            self.assertContains(response, 'Przypomnienie')
            self.assertContains(response, 'tasks-subtasks-toolbar')
            self.assertContains(response, 'tasks-work-log-summary')
            self.assertContains(response, 'workplace-team-sheet')
            self.assertContains(response, 'tasks-issue-feed-item')
            self.assertNotContains(response, '<summary>Planowanie</summary>')

    def test_category_reminder_and_history_save_in_own_domain(self):
        reminder = timezone.now().replace(second=0, microsecond=0) + timedelta(hours=1)
        response = self.client.post(self.task_url('edit/page/?tab=history'), self.data(task_type='meeting', reminder_at=reminder.isoformat()))
        self.assertEqual(response.status_code, 302)
        self.task.refresh_from_db()
        self.assertEqual(self.task.task_type, 'meeting')
        self.assertEqual(self.task.reminder_at, reminder)
        changes = self.task.activities.filter(action='updated').get().metadata['changes']
        self.assertIn('kategoria zadania', [change['field'] for change in changes])
        reminder_change = next(change for change in changes if change['field'] == 'przypomnienie')
        self.assertEqual(reminder_change['from_label'], '—')
        self.assertEqual(reminder_change['to_label'], timezone.localtime(reminder).strftime('%d.%m.%Y %H:%M'))

    def test_editor_visibility_uses_owner_permissions_and_preserves_private_children(self):
        child = SpaceTask.objects.create(space=self.space, parent=self.task, title='Private child', created_by=self.owner, visibility='private', private_owner=self.owner)
        SpaceTaskMembership.objects.create(task=child, user=self.member)
        self.assertEqual(self.client.post(self.task_url('edit/page/'), self.data(visibility='private')).status_code, 302)
        self.task.refresh_from_db()
        self.assertEqual(self.task.private_owner, self.owner)
        SpaceTaskMembership.objects.create(task=self.task, user=self.member, role='admin')
        self.login(self.member)
        self.assertEqual(self.client.post(self.task_url('edit/page/'), self.data(visibility='public')).status_code, 302)
        self.task.refresh_from_db()
        self.assertEqual(self.task.visibility, 'private')
        self.login(self.owner)
        self.assertEqual(self.client.post(self.task_url('edit/page/'), self.data(visibility='public')).status_code, 302)
        self.assertFalse(self.task.memberships.exists())
        self.assertTrue(child.memberships.filter(user=self.member).exists())

    def test_malformed_action_ids_return_not_found(self):
        for action in ['edit_work_log', 'delete_work_log']:
            self.assertEqual(self.client.post(self.task_url(), self.log_data(action, work_log_id='bad')).status_code, 404)
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'remove', 'member_id': 'bad'}).status_code, 404)

    def test_subtask_modal_preserves_parent_context_and_properties(self):
        response = self.client.post(self.task_url('?tab=subtasks&view=backlog'), {'action': 'create_subtask_modal', 'subtask-title': 'Podzadanie modal', 'subtask-description': 'Opis', 'subtask-status': 'in_progress', 'subtask-visibility': 'private'})
        self.assertEqual(response.status_code, 302)
        child = self.task.subtasks.get()
        self.assertEqual(child.status, 'in_progress')
        self.assertEqual(child.private_owner, self.owner)
        self.assertEqual(child.work_item.status, 'in_progress')
        self.assertEqual(child.description, 'Opis')
        self.assertEqual(response.url, self.task_url('?tab=subtasks&view=backlog'))

    def test_invalid_subtask_preserves_draft_and_opens_modal(self):
        response = self.client.post(self.task_url('?tab=subtasks'), {'action': 'create_subtask_modal', 'subtask-title': '', 'subtask-description': 'Szkic', 'subtask-status': 'bad', 'subtask-visibility': 'public'})
        self.assertEqual(response.status_code, 400)
        self.assertTrue(response.context['subtask_modal_open'])
        self.assertEqual(response.context['subtask_form']['description'].value(), 'Szkic')
        self.assertFalse(self.task.subtasks.exists())

    def test_subtask_bulk_delete_enforces_descendant_acl_and_scope(self):
        child = SpaceTask.objects.create(space=self.space, parent=self.task, title='Child', created_by=self.owner)
        unrelated = SpaceTask.objects.create(space=self.space, title='Other', created_by=self.owner)
        response = self.client.post(self.task_url(), {'action': 'delete_subtasks', 'subtask_ids': [child.pk, unrelated.pk]})
        self.assertEqual(response.status_code, 404)
        self.assertTrue(SpaceTask.objects.filter(pk=child.pk).exists())
        self.login(self.observer)
        self.assertEqual(self.client.post(self.task_url(), {'action': 'delete_subtasks', 'subtask_ids': [child.pk]}).status_code, 403)
        self.login(self.owner)
        self.assertEqual(self.client.post(self.task_url(), {'action': 'delete_subtasks', 'subtask_ids': [child.pk]}).status_code, 302)
        self.assertFalse(SpaceTask.objects.filter(pk=child.pk).exists())

    def test_time_entry_create_edit_delete_returns_shared_list_and_history(self):
        response = self.client.post(self.task_url(), self.log_data(), HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(response.status_code, 200)
        self.assertIn('tasks-work-log-sheet', response.json()['work_log_html'])
        entry = self.task.work_logs.get()
        self.assertEqual(entry.duration_minutes, 75)
        self.assertEqual(entry.author, self.owner)
        response = self.client.post(self.task_url(), self.log_data('edit_work_log', work_log_id=entry.pk, **{'worklog-hours': '2'}), HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(response.status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(entry.duration_minutes, 135)
        response = self.client.post(self.task_url(), {'action': 'delete_work_log', 'work_log_id': entry.pk}, HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(response.status_code, 200)
        self.assertIn('Brak wpisów w dzienniku pracy', response.json()['work_log_html'])
        self.assertFalse(SpaceTaskWorkLog.objects.exists())
        self.assertEqual(self.task.activities.filter(action__startswith='work_log_').count(), 3)

    def test_time_entry_invalid_duration_and_cross_task_edit(self):
        response = self.client.post(self.task_url(), self.log_data(**{'worklog-minutes': '60'}), HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(response.status_code, 400)
        self.assertIn('form_html', response.json())
        self.assertFalse(SpaceTaskWorkLog.objects.exists())
        other = SpaceTask.objects.create(space=self.space, title='Other', created_by=self.owner)
        now = timezone.now()
        entry = SpaceTaskWorkLog.objects.create(task=other, author=self.owner, started_at=now, ended_at=now+timedelta(hours=1), description='Other')
        self.assertEqual(self.client.post(self.task_url(), self.log_data('edit_work_log', work_log_id=entry.pk)).status_code, 404)
        self.login(self.observer)
        self.assertEqual(self.client.post(self.task_url(), self.log_data()).status_code, 403)

    def test_work_log_totals_and_pagination(self):
        now = timezone.now().replace(second=0, microsecond=0)
        SpaceTaskWorkLog.objects.bulk_create([SpaceTaskWorkLog(task=self.task, author=self.owner, started_at=now, ended_at=now+timedelta(minutes=10), description=str(index)) for index in range(56)])
        response = self.client.get(self.task_url('?view=backlog&tab=work-log&work_log_page=2'))
        self.assertEqual(response.context['work_log_total_minutes'], 560)
        self.assertEqual(len(response.context['work_log_page']), 6)
        self.assertIn('work_log_page=1', response.context['work_log_previous_url'])
        first = self.client.get(self.task_url('?view=backlog&tab=work-log'))
        self.assertEqual(len(first.context['work_log_page']), 50)
        self.assertIn('view=backlog', first.context['work_log_next_url'])
        self.assertIn('work_log_page=2', first.context['work_log_next_url'])

    def test_independent_task_lists_page_without_losing_space_context(self):
        from workplaces.services import scoped_workplace_app_path
        from .models import SpaceTaskActivity, SpaceTaskFile

        SpaceTaskActivity.objects.bulk_create([
            SpaceTaskActivity(task=self.task, kind=kind, actor=self.owner, message=f'{kind} {index}')
            for index in range(52) for kind in ('comment', 'system')
        ])
        SpaceTaskFile.objects.bulk_create([
            SpaceTaskFile(task=self.task, file=f'upload-{i}.txt', filename=f'Plik {i}.txt') for i in range(51)
        ])
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        target = self.task_url('?view=list&page=3&tab=main&files_page=2')
        first = self.client.get(api, {'url': target}).json()['data']
        self.assertEqual(len(first['comments']), 50)
        self.assertEqual(len(first['history']), 50)
        self.assertEqual(len(first['files']), 1)
        self.assertEqual(first['pagination']['files']['count'], 51)
        self.assertEqual(first['back_url'], self.url('?view=list&page=3'))
        link = first['pagination']['comments']['next']
        self.assertIn('files_page=2', link)
        second = self.client.get(api, {'url': link}).json()['data']
        self.assertEqual(len(second['comments']), 2)
        self.assertEqual(second['files'], first['files'])
        self.assertFalse({row['id'] for row in first['comments']} & {row['id'] for row in second['comments']})
        self.assertContains(self.client.get(link), '51–52 z 52')
        self.task.attachments.all().delete()
        updated = self.client.get(api, {'url': link}).json()
        self.assertIn('files_page=1', updated['url'])
        self.assertEqual(updated['data']['files'], [])

    def test_subtask_filters_sort_and_visibility_precede_pagination(self):
        from workplaces.services import scoped_workplace_app_path

        for index in range(51):
            child = SpaceTask.objects.create(space=self.space, parent=self.task, title=f'Etap {index:02}', created_by=self.owner)
        SpaceTask.objects.create(space=self.space, parent=self.task, title='Etap 99', created_by=self.owner,
                                 visibility='private', private_owner=self.owner)
        self.login(self.member)
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        target = self.task_url('?tab=subtasks&subtasks_sort=desc&subtasks_q=Etap&subtasks_status=new')
        first = self.client.get(api, {'url': target}).json()['data']
        self.assertEqual(first['pagination']['subtasks']['count'], 51)
        self.assertEqual(len(first['children']), 50)
        self.assertEqual(first['children'][0]['title'], 'Etap 50')
        second = self.client.get(api, {'url': first['pagination']['subtasks']['next']}).json()['data']
        self.assertEqual([row['title'] for row in second['children']], ['Etap 00'])
        link = self.client.get(self.url(f'tasks/{child.work_item.key}/?view=list&page=3')).url
        self.assertIn('subtasks_page=2', link)
        self.assertIn('page=3', link)
        self.assertContains(self.client.get(link), 'Etap 50')

    def test_inherited_member_page_preserves_search_and_includes_roles_from_all_pages(self):
        from workplaces.models import WorkplaceMembership
        from workplaces.services import scoped_workplace_app_path
        from .models import SpaceMembership

        users = get_user_model().objects.bulk_create([
            get_user_model()(username=f'worker-{i}', email=f'worker-{i:02}@example.test') for i in range(51)
        ])
        WorkplaceMembership.objects.bulk_create([WorkplaceMembership(workplace=self.workspace, user=user) for user in users])
        SpaceMembership.objects.bulk_create([
            SpaceMembership(space=self.space, user=user, role='observer' if i == 50 else 'member')
            for i, user in enumerate(users)
        ])
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        target = self.task_url('?tab=members&members_q=worker&members_sort=asc')
        first = self.client.get(api, {'url': target}).json()['data']['team']
        self.assertEqual(first['pagination']['count'], 51)
        self.assertEqual(len(first['members']), 50)
        self.assertIn('Obserwator', first['roles'])
        second = self.client.get(api, {'url': first['pagination']['next']}).json()['data']['team']
        self.assertEqual([person['email'] for person in second['members']], ['worker-50@example.test'])
        filtered = self.client.get(api, {'url': target + '&members_role=Obserwator'}).json()['data']['team']
        self.assertEqual(filtered['members'], second['members'])
        self.assertFalse(any(person['can_change'] for person in filtered['members']))

    def test_member_table_inherited_and_private_roles_share_remove(self):
        response = self.client.get(self.task_url('team/'))
        self.assertEqual(response.status_code, 200)
        self.assertIn('Właściciel', response.json()['members'])
        self.assertIn('Obserwator', response.json()['members'])
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        url = self.task_url('team/')
        response = self.client.post(url, {'action': 'share', 'email': self.member.email, 'role': 'observer'})
        self.assertEqual(response.status_code, 200)
        member = self.task.memberships.get()
        self.assertEqual(member.role, 'observer')
        self.assertEqual(self.client.post(url, {'action': 'role', 'member_id': member.pk, 'role': 'admin'}).status_code, 200)
        member.refresh_from_db()
        self.assertEqual(member.role, 'admin')
        self.assertEqual(self.client.post(url, {'action': 'remove', 'member_id': member.pk}).status_code, 200)
        self.assertFalse(self.task.memberships.exists())

    def test_member_observer_cannot_grant_and_public_share_is_rejected(self):
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'share', 'email': self.member.email, 'role': 'member'}).status_code, 400)
        self.assertFalse(self.task.memberships.exists())
        self.login(self.observer)
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'share', 'email': self.member.email, 'role': 'member'}).status_code, 403)
        self.assertEqual(self.client.get(self.task_url('team/candidates/?q=member')).status_code, 403)

    def test_public_team_cannot_change_or_remove_explicit_memberships(self):
        member = self.task.memberships.create(user=self.member, role='observer')
        url = self.task_url('team/')
        for data in (
            {'action': 'role', 'member_id': member.pk, 'role': 'member'},
            {'action': 'remove', 'member_id': member.pk},
            {'action': 'remove', 'member_ids': member.pk},
        ):
            with self.subTest(data=data):
                self.assertEqual(self.client.post(url, data).status_code, 403)
        member.refresh_from_db()
        self.assertEqual(member.role, 'observer')

    def test_bulk_task_member_removal_rejects_mixed_invalid_memberships(self):
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        member = self.task.memberships.create(user=self.member)
        protected = self.task.memberships.create(user=self.owner)
        outsider = get_user_model().objects.create_user(username='task-team-outsider', email='task-team-outsider@example.test')
        ineligible = self.task.memberships.create(user=outsider)
        other_task = SpaceTask.objects.create(space=self.space, title='Inne zadanie', created_by=self.owner)
        foreign = other_task.memberships.create(user=self.observer)
        url = self.task_url('team/')
        for invalid, status in (('invalid', 404), (foreign.pk, 404), (ineligible.pk, 404), (protected.pk, 403)):
            with self.subTest(member_id=invalid):
                response = self.client.post(url, {'action': 'remove', 'member_ids': f'{member.pk},{invalid}'})
                self.assertEqual(response.status_code, status)
        self.assertTrue(self.task.memberships.filter(pk=member.pk).exists())
        self.assertFalse(self.task.activities.filter(message='zmienił dostęp do zadania').exists())

    def test_bulk_task_member_removal_and_history_are_atomic(self):
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        member = self.task.memberships.create(user=self.member, role='admin')
        observer = self.task.memberships.create(user=self.observer, role='observer')
        child = SpaceTask.objects.create(space=self.space, parent=self.task, title='Prywatne podzadanie',
                                         visibility='private', private_owner=self.owner, created_by=self.owner)
        child.memberships.create(user=self.observer)
        url = self.task_url('team/')
        data = {'action': 'remove', 'member_ids': f'{member.pk},{observer.pk}'}
        with patch('spaces.task_team.record', side_effect=RuntimeError('Historia niedostępna')):
            with self.assertRaises(RuntimeError):
                self.client.post(url, data)
        self.assertEqual(self.task.memberships.count(), 2)
        self.assertTrue(child.memberships.filter(user=self.observer).exists())
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(self.task.memberships.exists())
        self.assertFalse(child.memberships.filter(user=self.observer).exists())
        activity = self.task.activities.get(message='zmienił dostęp do zadania')
        self.assertEqual(activity.actor, self.owner)

    def test_admin_cannot_change_or_remove_another_admin(self):
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        admin = SpaceTaskMembership.objects.create(task=self.task, user=self.member, role='admin')
        self.login(self.member)
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'role', 'member_id': admin.pk, 'role': 'member'}).status_code, 403)
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'remove', 'member_id': admin.pk}).status_code, 403)
        ordinary = SpaceTaskMembership.objects.create(task=self.task, user=self.observer, role='member')
        response = self.client.post(self.task_url('team/'), {'action': 'remove', 'member_ids': f'{ordinary.pk},{admin.pk}'})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'role', 'member_id': ordinary.pk, 'role': 'observer'}).status_code, 200)
        ordinary.refresh_from_db()
        self.assertEqual(ordinary.role, 'observer')
        self.assertEqual(self.client.post(self.task_url('team/'), {'action': 'role', 'member_id': ordinary.pk, 'role': 'admin'}).status_code, 403)

    def test_reminders_deliver_once_to_visible_recipient_and_withdraw(self):
        self.task.reminder_at = timezone.now()-timedelta(minutes=1)
        self.task.save()
        self.assertEqual(notification_sources(self.owner)['space-reminders'].count(), 1)
        self.assertEqual(notification_sources(self.owner)['space-reminders'].count(), 1)
        self.assertEqual(SpaceTaskReminder.objects.count(), 1)
        page = notification_page(self.owner, notification_filters(self.owner, {'view': 'reminders'}))
        self.assertIn('/space/scrum-szablon/tasks/SZ-1/', page['dashboard_notifications'][0]['url'])
        change_notification_state(self.owner, {'key': 'space-reminders:' + str(SpaceTaskReminder.objects.get().pk), 'action': 'read'})
        self.task.status = 'closed'
        self.task.save()
        self.assertFalse(notification_sources(self.owner)['space-reminders'].exists())

    def test_mentions_use_shared_picker_and_enforce_access(self):
        label = '@' + (self.member.get_full_name() or self.member.username).lstrip('@')
        metadata = [{'user_id': self.member.pk, 'start': 0, 'end': len(label)}]
        response = self.client.post(self.task_url(), {'action': 'comment', 'activity_comment': label + ' sprawdź', 'activity_mentions': json.dumps(metadata)})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(notification_sources(self.member)['spaces'].filter(inbox_mentioned=True).count(), 1)
        from .models import SpaceMembership
        SpaceMembership.objects.filter(space=self.space, user=self.member).delete()
        self.assertFalse(notification_sources(self.member)['spaces'].exists())
