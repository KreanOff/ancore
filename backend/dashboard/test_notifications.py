from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import Client, TestCase
from django.urls import reverse
from django.utils import timezone

from dashboard.models import NotificationState
from dashboard.notification_service import DASHBOARD_NOTIFICATION_LIMIT, notification_page, notification_summary
from dashboard.reminders import space_reminders_for_user
from spaces.models import SpaceTaskActivity, SpaceTaskReminder
from spaces.testing import make_task
from workplaces.models import WorkplaceMembership, create_workplace_for_user


class NotificationCenterTests(TestCase):
    def setUp(self):
        users = get_user_model().objects
        self.owner = users.create_user(username='inbox-owner', email='inbox-owner@example.test')
        self.member = users.create_user(username='inbox-member', email='inbox-member@example.test')
        self.outsider = users.create_user(username='inbox-outsider', email='inbox-outsider@example.test')
        self.workspace = create_workplace_for_user(self.owner, 'Wspólny')
        self.other_workspace = create_workplace_for_user(self.owner, 'Prywatny')
        self.membership = WorkplaceMembership.objects.create(workplace=self.workspace, user=self.member, role='member')
        self.task = make_task(user=self.owner, workplace=self.workspace, title='Wdrożenie')
        self.activity = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', action='commented', message='Gotowe do sprawdzenia')
        self.client.force_login(self.member)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def feed(self, **params):
        return self.client.get(reverse('notifications'), params, HTTP_X_REQUESTED_WITH='XMLHttpRequest')

    def act(self, action, key=None, **params):
        return self.client.post(reverse('notification_action'), {'action': action, 'key': key or f'spaces:{self.activity.pk}', **params})

    def summary(self):
        return self.client.get(reverse('notifications'), {'summary': '1'}).json()

    def reminder(self, task=None, pk=None):
        task = task or self.task
        task.assignee = self.member
        task.reminder_at = timezone.now() - timedelta(minutes=1)
        task.save(update_fields=['assignee', 'reminder_at'])
        return SpaceTaskReminder.objects.create(task=task, recipient=self.member, scheduled_at=task.reminder_at, **({'pk': pk} if pk else {}))

    def test_history_is_excluded_from_every_view_and_summary(self):
        before = self.summary()
        keys = []
        history = self.task.activities.create(actor=self.owner, kind='system', action='updated', message='Bieżąca historia')
        keys.append(f'spaces:{history.pk}')
        NotificationState.objects.create(user=self.member, space_activity=history, is_read=False)
        for workspace in ['', str(self.workspace.pk)]:
            for view in ['all', 'unread', 'reminders', 'mentions', 'following', 'archived']:
                with self.subTest(workspace=workspace, view=view):
                    payload = self.feed(view=view, workspace=workspace).json()
                    self.assertEqual(payload['total'], 1 if view in {'all', 'unread'} else 0)
                    for key in keys:
                        self.assertNotIn(f'data-notification-key="{key}"', payload['html'])
        self.assertEqual(self.summary(), before)
        self.assertTrue(self.task.activities.filter(pk=history.pk).exists())

    def test_history_cannot_be_changed_through_inbox_actions_or_bulk_snapshots(self):
        receipts = []
        for source, task in [('spaces', self.task)]:
            activity = task.activities.create(actor=self.owner, kind='system', action='updated')
            field = 'space_activity'
            receipt = NotificationState.objects.create(user=self.member, **{field: activity}, is_read=False)
            receipts.append(receipt)
            for action in ['read', 'unread', 'archive', 'restore', 'delete']:
                with self.subTest(source=source, action=action):
                    self.assertEqual(self.act(action, f'{source}:{activity.pk}').status_code, 404)
        snapshot = self.feed().json()['snapshot']
        for action in ['read_all', 'delete_all']:
            self.assertEqual(self.act(action, snapshot=snapshot).status_code, 200)
            for receipt in receipts:
                receipt.refresh_from_db()
                self.assertFalse(receipt.is_read or receipt.is_archived or receipt.is_deleted)
        self.assertEqual(self.feed().json()['total'], 0)
        self.assertEqual(self.summary()['unread_count'], 0)

    def test_history_only_renders_empty_state_and_preserves_object_history(self):
        self.activity.delete()
        self.task.activities.create(actor=self.owner, kind='system', action='updated')
        self.assertTrue(self.task.activities.filter(kind='system').exists())
        for user in [self.member, self.owner]:
            self.client.force_login(user)
            payload = self.feed().json()
            self.assertEqual(payload['total'], 0)
            self.assertEqual(payload['unread_count'], 0)
            self.assertIn('Brak nowych powiadomień.', payload['html'])
            self.assertIn('Komentarze, wzmianki i przypomnienia', payload['html'])

    def test_opening_is_read_only_and_own_actions_do_not_count_as_unread(self):
        self.assertEqual(self.summary()['unread_count'], 1)
        self.feed()
        self.assertFalse(NotificationState.objects.exists())
        self.client.force_login(self.owner)
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertIn('Wdrożenie', self.feed().json()['html'])
        self.act('unread')
        self.assertEqual(self.summary()['unread_count'], 1)

    def test_partial_navigation_to_retired_page_redirects_home(self):
        response = self.client.get(reverse('notifications'), HTTP_X_REQUESTED_WITH='XMLHttpRequest', HTTP_ACCEPT='text/html')
        self.assertRedirects(response, reverse('home'))

    def test_read_state_is_persistent_idempotent_and_personal(self):
        for _ in range(2):
            self.assertEqual(self.act('read').status_code, 200)
        self.assertEqual(NotificationState.objects.count(), 1)
        self.assertEqual(self.summary()['unread_count'], 0)
        self.client.force_login(self.member)
        self.assertNotIn('Gotowe do sprawdzenia', self.feed(view='unread').json()['html'])
        self.act('unread')
        self.assertIn('Gotowe do sprawdzenia', self.feed(view='unread').json()['html'])
        self.assertFalse(NotificationState.objects.filter(user=self.owner).exists())

    def test_archive_and_restore_do_not_remove_activity(self):
        self.assertEqual(self.act('archive').status_code, 200)
        self.assertNotIn('Gotowe do sprawdzenia', self.feed().json()['html'])
        self.assertIn('Gotowe do sprawdzenia', self.feed(view='archived').json()['html'])
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.activity.pk).exists())
        self.assertEqual(self.act('restore').status_code, 200)
        self.assertIn('Gotowe do sprawdzenia', self.feed().json()['html'])
        self.assertEqual(self.summary()['unread_count'], 0)

    def test_foreign_records_revoked_access_and_owner_mismatch_are_rejected(self):
        foreign = make_task(user=self.owner, workplace=self.other_workspace, title='Tajne')
        corrupt = make_task(user=self.outsider, workplace=self.workspace, title='Nieprawidłowy właściciel')
        for task in (foreign, corrupt):
            activity = SpaceTaskActivity.objects.create(task=task, actor=self.owner, kind='comment', action='commented')
            self.assertEqual(self.act('read', f'spaces:{activity.pk}').status_code, 404)
        self.assertNotIn('Tajne', self.feed().json()['html'])
        self.assertNotIn('Nieprawidłowy właściciel', self.feed().json()['html'])
        self.act('read')
        self.membership.is_active = False
        self.membership.save(update_fields=['is_active'])
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertEqual(self.act('unread').status_code, 404)
        self.assertNotIn('Wdrożenie', self.feed().json()['html'])

    def test_workspace_filter_checks_membership(self):
        self.assertIn('Wdrożenie', self.feed(workspace=self.workspace.pk).json()['html'])
        for workspace in (self.other_workspace.pk, 'bad', '9' * 100):
            self.assertEqual(self.feed(workspace=workspace).status_code, 404)
        self.assertEqual(self.feed(view='invalid').status_code, 400)
        self.assertEqual(self.feed(view='invitations').status_code, 400)

    def test_panel_unread_count_follows_workspace_independently_of_current_tab(self):
        self.reminder()
        second = create_workplace_for_user(self.member, 'Osobiste')
        task = make_task(user=self.member, workplace=second, title='Drugie zadanie')
        task.activities.create(actor=self.owner, kind='comment', action='commented', message='Drugi komentarz')
        for workspace, expected in [('', 3), (self.workspace.pk, 2), (second.pk, 1)]:
            with self.subTest(workspace=workspace):
                payload = self.feed(view='reminders', workspace=workspace).json()
                self.assertEqual(payload['unread_count'], 3)
                self.assertEqual(payload['workspace_unread_count'], expected)
                self.assertEqual(payload['filtered_unread_count'], int(workspace != second.pk))

    def test_panel_delivers_reminders_once_and_only_filters_the_list(self):
        second = create_workplace_for_user(self.member, 'Osobiste')
        task = make_task(user=self.member, workplace=second, title='Poza filtrem',
                         reminder_at=timezone.now() - timedelta(minutes=1))
        comment = task.activities.create(actor=self.owner, kind='comment')
        with patch('dashboard.notification_service.space_reminders_for_user', wraps=space_reminders_for_user) as deliver:
            response = self.feed(workspace=self.workspace.pk)
        deliver.assert_called_once_with(self.member)
        reminder = SpaceTaskReminder.objects.get(task=task, recipient=self.member)
        data = response.json()
        self.assertEqual(data['revision'], [reminder.pk, comment.pk])
        self.assertEqual(data['unread_count'], 3)
        self.assertEqual((data['total'], data['workspace_unread_count'], data['filtered_unread_count']), (1, 1, 1))
        self.assertNotIn(task.title, data['html'])

    def test_summary_reads_latest_and_active_unread_together_per_source(self):
        reminder = self.reminder()
        # Another account's state must not duplicate or mask this user's comment.
        NotificationState.objects.create(user=self.owner, space_activity=self.activity, is_deleted=True)
        archived = self.task.activities.create(actor=self.owner, kind='comment')
        NotificationState.objects.create(user=self.member, space_activity=archived, is_archived=True, is_read=False)
        older = self.task.activities.create(actor=self.member, kind='comment')
        SpaceTaskActivity.objects.filter(pk=older.pk).update(created_at=timezone.now() - timedelta(days=1))
        deleted = self.task.activities.create(actor=self.owner, kind='comment')
        NotificationState.objects.create(user=self.member, space_activity=deleted, is_deleted=True)
        # Check due reminders, then fetch one result per source.
        with self.assertNumQueries(3):
            summary = notification_summary(self.member)
        self.assertEqual(summary, {'unread_count': 2, 'revision': [reminder.pk, archived.pk]})

    def test_mixed_list_aggregates_total_and_unread_per_source(self):
        self.reminder()
        self.task.activities.create(actor=self.member, kind='comment')
        # Check delivery, two aggregates, ordered keys, two sets of visible rows.
        with self.assertNumQueries(6):
            page = notification_page(self.member, {'view': 'all', 'workspace': ''})
        self.assertEqual((page['dashboard_notification_count'], page['filtered_unread_count']), (3, 2))
        self.assertEqual(page['deletable_count'], 3)

    def test_panel_html_offers_actions_for_current_item_state(self):
        page = self.client.get(reverse('home'))
        self.assertContains(page, 'class="notifications-tabs work-tabs app-page-tabs"')
        self.assertContains(page, 'class="app-page-tab-count" data-notifications-unread-count')
        self.assertNotContains(page, 'data-notification-filter="following"')
        for tab in ('all', 'unread', 'reminders', 'mentions', 'archived'):
            self.assertContains(page, f'data-notification-filter="{tab}"')

        html = self.feed().json()['html']
        self.assertIn(f'<span class="notification-card__key">#{self.task.work_item.key}</span>', html)
        self.assertIn(self.task.space.name, html)
        self.assertIn('aria-label="Oznacz jako przeczytane"', html)
        for action in ('read', 'archive', 'delete'):
            self.assertIn(f'data-notification-action="{action}"', html)
        self.assertEqual(html.count('data-notification-action='), 3)

        self.act('read')
        html = self.feed().json()['html']
        self.assertIn('data-notification-action="unread"', html)
        self.assertNotIn('data-notification-action="read"', html)

        self.act('archive')
        html = self.feed(view='archived').json()['html']
        self.assertIn('data-notification-action="restore"', html)
        self.assertIn('data-notification-action="delete"', html)
        self.assertEqual(html.count('data-notification-action='), 2)

        self.reminder()
        html = self.feed(view='reminders').json()['html']
        self.assertIn('data-icon="calendar-clock"', html)
        self.assertNotIn('dashboard-notification-avatar', html)

    def test_retired_sources_and_invalid_keys_rejected(self):
        for key in ('workplace:1', 'tasks:0', 'tasks:abc', 'tasks:' + '9' * 100, 'users:1'):
            self.assertEqual(self.act('read', key).status_code, 404)
        self.assertEqual(self.act('invalid-action').status_code, 400)

    def test_delete_is_personal_persistent_idempotent_and_preserves_sources(self):
        original_total = self.feed().json()['total']
        for key in (f'spaces:{self.activity.pk}',):
            for _ in range(2):
                self.assertEqual(self.act('delete', key).status_code, 200)
            for action in ('read', 'unread', 'archive', 'restore'):
                self.assertEqual(self.act(action, key).status_code, 404)
        self.client.force_login(self.member)
        self.assertEqual(self.feed().json()['total'], original_total - 1)
        self.assertEqual(self.feed(view='archived').json()['total'], 0)
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.activity.pk).exists())
        self.client.force_login(self.owner)
        self.assertIn(f'data-notification-key="spaces:{self.activity.pk}"', self.feed().json()['html'])
        self.assertFalse(NotificationState.objects.filter(user=self.owner).exists())

    def test_delete_rechecks_access_and_rejects_foreign_keys(self):
        foreign = make_task(user=self.owner, workplace=self.other_workspace, title='Prywatne')
        foreign_comment = foreign.activities.create(actor=self.owner, kind='comment', action='commented')
        for key in (f'spaces:{foreign_comment.pk}', 'workplace:1', 'tasks:bad', 'tasks:' + '9' * 100):
            self.assertEqual(self.act('delete', key).status_code, 404)
        snapshot = self.feed(workspace=self.workspace.pk).json()['snapshot']
        self.membership.is_active = False
        self.membership.save(update_fields=['is_active'])
        self.assertEqual(self.act('delete').status_code, 404)
        self.assertEqual(self.act('delete_all', snapshot=snapshot).status_code, 404)
        self.assertFalse(NotificationState.objects.filter(user=self.member).exists())

    def test_bulk_delete_includes_comments_and_reminders_and_preserves_sources(self):
        reminder = self.reminder()
        payload = self.feed().json()
        self.assertEqual((payload['total'], payload['deletable_count']), (2, 2))
        self.assertEqual(self.act('delete_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(self.feed().json()['total'], 0)
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertTrue(NotificationState.objects.get(user=self.member, space_activity=self.activity).is_deleted)
        self.assertTrue(NotificationState.objects.get(user=self.member, space_reminder=reminder).is_deleted)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.activity.pk).exists())
        self.assertTrue(SpaceTaskReminder.objects.filter(pk=reminder.pk).exists())

    def test_bulk_delete_covers_all_pages_but_preserves_archived_and_new_items(self):
        self.act('archive')
        SpaceTaskActivity.objects.bulk_create([SpaceTaskActivity(task=self.task, actor=self.owner, kind='comment', action='commented', message=f'Komentarz {i}') for i in range(505)])
        payload = self.feed(workspace=self.workspace.pk).json()
        self.assertGreater(payload['total'], 500)
        new = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', action='commented', message='Nowsze niż lista')
        for _ in range(2):
            self.assertEqual(self.act('delete_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(NotificationState.objects.filter(user=self.member, is_deleted=True).count(), payload['total'])
        self.assertEqual(self.feed().json()['total'], 1)
        self.assertEqual(self.summary()['unread_count'], 1)
        self.assertFalse(NotificationState.objects.filter(user=self.member, space_activity=new).exists())
        self.assertEqual(self.feed(view='archived').json()['total'], 1)
        archived = self.feed(view='archived').json()
        self.assertEqual(self.act('delete_all', snapshot=archived['snapshot']).status_code, 200)
        self.assertEqual(self.feed(view='archived').json()['total'], 0)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.activity.pk).exists())

    def test_bulk_delete_respects_workspace_and_validates_snapshot(self):
        second = create_workplace_for_user(self.member, 'Osobiste')
        task = make_task(user=self.member, workplace=second, title='Pozostawione')
        task.activities.create(actor=self.member, kind='comment', action='commented', message='Komentarz w drugim Workspace')
        payload = self.feed(workspace=self.workspace.pk).json()
        self.assertEqual(self.act('delete_all', snapshot='invalid').status_code, 400)
        self.client.force_login(self.outsider)
        self.assertEqual(self.act('delete_all', snapshot=payload['snapshot']).status_code, 400)
        self.client.force_login(self.member)
        self.assertEqual(self.act('delete_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertIn('Pozostawione', self.feed().json()['html'])
        self.assertFalse(NotificationState.objects.filter(user=self.member, space_activity__task=task).exists())
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertNotIn('Wdrożenie', self.feed().json()['html'])

    def test_bulk_read_uses_snapshot_and_filters_and_preserves_new_arrivals(self):
        payload = self.feed(workspace=self.workspace.pk).json()
        new = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', action='commented', message='Nowa wiadomość')
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(self.summary()['unread_count'], 1)
        self.assertFalse(NotificationState.objects.filter(user=self.member, space_activity=new).exists())
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(self.summary()['unread_count'], 1)
        self.assertEqual(self.act('read_all', snapshot='invalid').status_code, 400)
        self.client.force_login(self.outsider)
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 400)

    def test_bulk_read_includes_comments_and_reminders(self):
        reminder = self.reminder()
        payload = self.feed().json()
        self.assertEqual(payload['total'], 2)
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(self.summary()['unread_count'], 0)
        self.assertTrue(NotificationState.objects.get(user=self.member, space_activity=self.activity).is_read)
        self.assertTrue(NotificationState.objects.get(user=self.member, space_reminder=reminder).is_read)

    def test_bulk_read_handles_more_than_one_page(self):
        SpaceTaskActivity.objects.bulk_create([SpaceTaskActivity(task=self.task, actor=self.owner, kind='comment', action='commented', message=f'Komentarz {i}') for i in range(60)])
        payload = self.feed(view='unread').json()
        self.assertEqual(payload['count'], DASHBOARD_NOTIFICATION_LIMIT)
        self.assertEqual(payload['total'], 61)
        self.assertEqual(self.act('read_all', snapshot=payload['snapshot']).status_code, 200)
        self.assertEqual(self.summary()['unread_count'], 0)

    def test_bulk_does_not_change_archived_or_other_workspace_items(self):
        self.act('archive')
        self.client.force_login(self.owner)
        private_task = make_task(user=self.owner, workplace=self.other_workspace, title='Druga przestrzeń')
        private_activity = SpaceTaskActivity.objects.create(task=private_task, actor=self.outsider, kind='comment', action='commented', message='Prywatny komentarz')
        payload = self.feed(workspace=self.workspace.pk).json()
        self.act('read_all', snapshot=payload['snapshot'])
        self.assertFalse(NotificationState.objects.filter(user=self.owner, space_activity=private_activity).exists())
        self.assertTrue(NotificationState.objects.get(user=self.member, space_activity=self.activity).is_archived)

    def test_cursor_pagination_is_stable_with_equal_timestamps_and_new_arrivals(self):
        SpaceTaskActivity.objects.bulk_create([SpaceTaskActivity(task=self.task, actor=self.owner, kind='comment', action='commented', message=f'Komentarz {i}') for i in range(55)])
        SpaceTaskActivity.objects.bulk_create([SpaceTaskActivity(task=self.task, actor=self.owner, kind='system', message=f'Historia {i}') for i in range(30)])
        moment = timezone.now() - timedelta(days=1)
        SpaceTaskActivity.objects.filter(task=self.task).update(created_at=moment)
        filters = {'view': 'all', 'workspace': ''}
        first = notification_page(self.member, filters)
        new = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', action='commented', message='Po otwarciu')
        seen = [item['key'] for item in first['dashboard_notifications']]
        last = self.feed(cursor=first['snapshot'], page=2).json()
        self.assertEqual((last['page'], last['count'], last['total']), (2, 6, 56))
        self.assertNotIn('Po otwarciu', last['html'])
        self.assertIn('aria-current="page"', last['html'])
        self.assertIn('51–56 z 56', last['html'])
        cursor = first['next_cursor']
        while cursor:
            page = notification_page(self.member, filters, cursor)
            seen.extend(item['key'] for item in page['dashboard_notifications'])
            cursor = page['next_cursor']
        self.assertEqual(len(seen), 56)
        self.assertEqual(len(seen), len(set(seen)))
        self.assertNotIn(f'spaces:{new.pk}', seen)
        self.assertEqual(self.feed(cursor='bad').status_code, 400)
        self.assertEqual(self.feed(cursor=first['next_cursor'], view='unread').status_code, 400)

    def test_cursor_keeps_global_order_across_reminders_and_comments_with_equal_ids_and_dates(self):
        # Both source tables can contain the same PK; the source is the final tie breaker.
        comments = [self.activity]
        comments += SpaceTaskActivity.objects.bulk_create([
            SpaceTaskActivity(task=self.task, actor=self.owner, kind='comment', message=f'Komentarz {index}')
            for index in range(DASHBOARD_NOTIFICATION_LIMIT // 2)
        ])
        reminders = []
        for index, comment in enumerate(comments):
            task = make_task(user=self.owner, workplace=self.workspace, space=self.task.space, title=f'Przypomnienie {index}')
            reminders.append(self.reminder(task, pk=comment.pk))
        moment = timezone.now() - timedelta(days=1)
        SpaceTaskActivity.objects.filter(pk__in=[item.pk for item in comments]).update(created_at=moment)
        SpaceTaskReminder.objects.filter(pk__in=[item.pk for item in reminders]).update(created_at=moment)
        expected = [key for pk in sorted((item.pk for item in comments), reverse=True)
                    for key in (f'space-reminders:{pk}', f'spaces:{pk}')]
        filters = {'view': 'all', 'workspace': str(self.workspace.pk)}
        page = notification_page(self.member, filters)
        self.assertTrue(page['next_cursor'])
        second = notification_page(self.member, filters, page['snapshot'], number=2)
        self.assertEqual([item['key'] for item in second['dashboard_notifications']], expected[DASHBOARD_NOTIFICATION_LIMIT:])
        newer = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', message='Po otwarciu')
        seen = []
        while True:
            self.assertEqual(page['dashboard_notification_count'], len(expected))
            seen.extend(item['key'] for item in page['dashboard_notifications'])
            if not page['next_cursor']:
                break
            page = notification_page(self.member, filters, page['next_cursor'])
        self.assertEqual(seen, expected)
        self.assertNotIn(f'spaces:{newer.pk}', seen)

    def test_deleted_source_cleans_receipt(self):
        self.act('read')
        self.activity.delete()
        self.assertFalse(NotificationState.objects.exists())

    def test_receipt_constraints_require_one_unique_source(self):
        reminder = self.reminder()
        for values in ({}, {'space_activity': self.activity, 'space_reminder': reminder}):
            with self.assertRaises(IntegrityError), transaction.atomic():
                NotificationState.objects.create(user=self.member, **values)
        self.act('read')
        with self.assertRaises(IntegrityError), transaction.atomic():
            NotificationState.objects.create(user=self.member, space_activity=self.activity)
        NotificationState.objects.create(user=self.member, space_reminder=reminder)
        with self.assertRaises(IntegrityError), transaction.atomic():
            NotificationState.objects.create(user=self.member, space_reminder=reminder)

    def test_html_escapes_content_and_links_include_stable_pk_and_workspace(self):
        self.activity.message = '<script>alert("x")</script>'
        self.activity.save(update_fields=['message'])
        html = self.feed().json()['html']
        self.assertNotIn('<script>', html)
        self.assertIn('&lt;script&gt;', html)
        self.assertIn(f'/tasks/{self.task.work_item.key}/', html)
        self.assertIn(f'/workplaces/{self.workspace.slug}/space/{self.task.space.slug}/tasks/', html)

    def test_writes_require_post_authentication_and_csrf(self):
        url = reverse('notification_action')
        self.assertEqual(self.client.get(url).status_code, 405)
        protected = Client(enforce_csrf_checks=True)
        protected.force_login(self.member)
        self.assertEqual(protected.post(url, {'action': 'read', 'key': f'spaces:{self.activity.pk}'}).status_code, 403)
        self.client.logout()
        self.assertEqual(self.act('read').status_code, 302)
        self.assertEqual(self.feed().status_code, 302)
