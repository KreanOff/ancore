import json
from datetime import timedelta
from xml.etree import ElementTree

from django.contrib.auth import get_user_model
from django.contrib.staticfiles import finders
from django.templatetags.static import static
from django.test import Client, SimpleTestCase, TestCase
from django.urls import reverse
from django.utils import timezone

from dashboard.gadget_catalog import GADGET_ICONS
from dashboard.models import NotificationState
from dashboard.notification_service import DASHBOARD_NOTIFICATION_LIMIT
from spaces.defaults import ISSUE_TYPE_ICON_VALUES, STATUS_ICON_VALUES
from spaces.models import SpaceTask, SpaceTaskActivity, SpaceTaskReminder
from spaces.testing import make_space, make_task
from tasks.models import TaskTag
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path


class MarathonIconTests(SimpleTestCase):
    def test_selectable_icons_and_dashboard_gadgets_have_symbols(self):
        sprite = ElementTree.parse(finders.find('img/marathon/icons.svg'))
        symbols = {node.get('id') for node in sprite.findall('{*}symbol')}
        required = ISSUE_TYPE_ICON_VALUES | STATUS_ICON_VALUES | set(GADGET_ICONS.values())
        required |= {name for name, _ in TaskTag.ICON_CHOICES}
        self.assertEqual(required - symbols, set())


class GlobalPanelsApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='panels-owner', email='panels-owner@example.test')
        cls.member = users.objects.create_user(username='panels-member', email='panels-member@example.test')
        cls.outsider = users.objects.create_user(username='panels-outsider', email='panels-outsider@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Panele wspólne')
        cls.personal = create_workplace_for_user(cls.member, 'Panele osobiste')
        cls.foreign = create_workplace_for_user(cls.outsider, 'Panele obce')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Szukana przestrzeń')
        cls.private = make_space(user=cls.owner, workplace=cls.workspace, name='Tajna przestrzeń', visibility='private', private_owner=cls.owner)
        cls.task = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Szukane zadanie')
        cls.hidden = SpaceTask.objects.create(space=cls.private, created_by=cls.owner, title='Tajne zadanie', assignee=cls.member)
        cls.comment = SpaceTaskActivity.objects.create(task=cls.task, actor=cls.owner, kind='comment', action='commented', message='Komentarz <script>tekst</script>')
        cls.secret = SpaceTaskActivity.objects.create(task=cls.hidden, actor=cls.owner, kind='comment', message='Tajny komentarz')

    def setUp(self):
        self.client.force_login(self.member)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def api(self, name='notifications', params=None, body=None, client=None, workspace=None):
        target = reverse(name)
        if params:
            from urllib.parse import urlencode
            target += '?' + urlencode(params)
        url = scoped_workplace_app_path(workspace or self.workspace, 'api', 'v1/page/')
        if body is None:
            return (client or self.client).get(url, {'url': target})
        from urllib.parse import urlencode
        return (client or self.client).post(url + '?' + urlencode({'url': target}), json.dumps(body), content_type='application/json')

    def action(self, action, key=None, **extra):
        return self.api('notification_action', body={'action': action, 'key': key or f'spaces:{self.comment.pk}', **extra})

    def test_summary_from_another_window_keeps_explicit_workspace_and_checks_access(self):
        self.client.post(reverse('workplaces:switch', args=[self.personal.pk]))
        for workspace, status in ((self.workspace, 200), (self.foreign, 403)):
            response = self.api(params={'summary': '1'}, workspace=workspace)
            self.assertEqual(response.status_code, status)
            self.assertEqual(self.client.session['active_workplace_id'], self.personal.pk)
        self.client.get(scoped_workplace_app_path(self.workspace, 'for-you'))
        self.assertEqual(self.client.session['active_workplace_id'], self.workspace.pk)

    def test_only_automatic_summary_requests_leave_an_idle_user_inactive(self):
        status = get_user_model().PresenceStatus
        self.client.post(reverse('presence_ping'), {'active': False}, content_type='application/json')
        self.member.refresh_from_db()
        self.assertEqual(self.member.presence_status, status.INACTIVE)
        last_seen = self.member.last_seen_at
        for url, params in (
            (reverse('notifications'), {'summary': '1'}),
            (reverse('react-page'), {'url': reverse('notifications') + '?summary=1'}),
            (scoped_workplace_app_path(self.workspace, 'api', 'v1/page/'),
             {'url': reverse('notifications') + '?summary=1'}),
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url, params).status_code, 200)
                self.member.refresh_from_db()
                self.assertEqual((self.member.presence_status, self.member.last_seen_at),
                                 (status.INACTIVE, last_seen))
        self.assertEqual(self.api().status_code, 200)
        self.member.refresh_from_db()
        self.assertEqual(self.member.presence_status, status.ACTIVE)

    def test_shared_shell_bootstrap_uses_scoped_api_and_legacy_handlers_are_not_loaded(self):
        for route in (reverse('profile'), scoped_workplace_app_path(self.workspace, 'spaces'), scoped_workplace_app_path(self.workspace, 'calendar')):
            with self.subTest(route=route):
                response = self.client.get(route)
                self.assertEqual(response.status_code, 200)
                self.assertContains(response, 'data-react-global-panels')
                self.assertContains(response, 'ancore-global-panels-data')
                self.assertContains(response, 'app-global-search-host')
                self.assertContains(response, 'app-sticker-host')
                self.assertContains(response, scoped_workplace_app_path(self.workspace, 'api', 'v1/page/'))
                for legacy in ('js/global-search.js', 'js/notifications-panel.js', 'js/sticky-note.js'):
                    self.assertNotContains(response, legacy)

    def test_auth_pages_do_not_mount_personal_panels(self):
        self.client.logout()
        for name in ('login', 'register'):
            self.assertNotContains(self.client.get(reverse(name)), 'data-react-global-panels')

    def test_auth_and_workspace_use_the_same_local_icon_catalog(self):
        responses = [self.client.get(reverse('profile')), Client().get(reverse('login'))]
        for response in responses:
            with self.subTest(path=response.request['PATH_INFO']):
                self.assertContains(response, f'data-icon-sprite="{static("img/marathon/icons.svg")}"')
                html = response.content.decode()
                self.assertLess(html.index('js/marathon-icons.js'), html.index('js/ancore-icons.js'))
                self.assertNotIn('vendor/lucide/', html)

    def test_topbar_icons_match_the_react_shell_and_marathon_sprite(self):
        response = self.client.get(reverse('spaces:index'))
        sprite = 'img/marathon/icons.svg'
        symbols = {node.get('id') for node in ElementTree.parse(finders.find(sprite)).findall('{*}symbol')}
        self.assertContains(response, f'data-icon-sprite="{static(sprite)}"')
        shell = response.context['global_panels']['shell']
        links = [shell['links'][key] for key in ('for-you', 'calendar', 'documents', 'office')]
        for item in [*links, *shell['collections']]:
            with self.subTest(key=item['key']):
                self.assertIn(item['icon'], symbols)
                # Submenu rows can reuse the module symbol with a saved color.
                self.assertContains(response, f'''
                    <svg class="ancore-icon nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <use href="{static(sprite)}#{item['icon']}" fill="currentColor" stroke="none"></use>
                    </svg>
                ''', count=1, html=True)
        self.assertIn('chevron-down', symbols)
        self.assertContains(response, f'href="{static(sprite)}#chevron-down"', count=4)

    def test_compact_topbar_without_javascript_controls_existing_navigation(self):
        calendar_url = scoped_workplace_app_path(self.workspace, 'calendar')
        fallback = f'''
            <details class="app-topnav__compact">
                <summary class="app-topnav__link" aria-controls="app-topnav-links">
                    Menu <svg class="ancore-icon app-topnav__chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <use href="{static('img/marathon/icons.svg')}#chevron-down" fill="currentColor" stroke="none"></use>
                    </svg>
                </summary>
            </details>
        '''
        for path in (reverse('spaces:index'), scoped_workplace_app_path(self.workspace, 'spaces')):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertContains(response, fallback, count=1, html=True)
                self.assertContains(response, 'id="app-topnav-links"', count=1)
                links = response.content.decode().split('id="app-topnav-links"', 1)[1].split('</nav>', 1)[0]
                self.assertIn(f'href="{calendar_url}"', links)
                self.assertIn('data-sidebar-group="spaces"', links)
                self.assertIn('class="app-topnav__link active"', links)
                self.assertIn('data-sidebar-space-action', links)
                self.assertIn(self.space.name, links)
                self.assertNotIn(self.private.name, links)

    def test_topbar_skips_disabled_modules_and_guest_editing_actions(self):
        self.workspace.disabled_modules = ['calendar', 'filters']
        self.workspace.save(update_fields=['disabled_modules'])
        self.membership.role = WorkplaceMembership.Role.GUEST
        self.membership.save(update_fields=['role'])
        response = self.client.get(scoped_workplace_app_path(self.workspace, 'spaces'))
        self.assertEqual(response.status_code, 200)
        links = response.content.decode().split('id="app-topnav-links"', 1)[1].split('</nav>', 1)[0]
        self.assertIn('data-sidebar-group="spaces"', links)
        self.assertIn('data-sidebar-space-favorite', links)
        self.assertNotIn('data-sidebar-group="filters"', links)
        self.assertNotIn('data-sidebar-source-item="calendar"', links)
        self.assertNotIn('data-sidebar-group-action', links)
        self.assertNotIn('data-sidebar-space-action', links)

    def test_search_and_inbox_require_session_and_actions_require_csrf(self):
        client = Client(enforce_csrf_checks=True)
        for name in ('global_search', 'notifications'):
            self.assertEqual(self.api(name, client=client).status_code, 401)
        client.force_login(self.member)
        self.assertEqual(self.api('notification_action', client=client, body={'action': 'read', 'key': f'spaces:{self.comment.pk}'}).status_code, 403)

    def test_search_keeps_workspace_and_space_acl(self):
        payload = self.api('global_search', {'q': 'Szukane'}).json()
        results = [item for group in payload['groups'] for item in group['results']]
        self.assertTrue(any(item['title'] == self.task.title for item in results))
        self.assertTrue(any(self.task.work_item.key in item['url'] for item in results))
        hidden = self.api('global_search', {'q': 'Tajne'})
        self.assertNotContains(hidden, self.hidden.title)
        self.assertNotContains(hidden, self.secret.message)
        self.assertEqual(hidden['Cache-Control'], 'no-store')

    def test_scoped_search_does_not_follow_another_tabs_active_workspace(self):
        session = self.client.session
        session['active_workplace_id'] = self.personal.pk
        session.save()
        self.assertEqual(self.api('global_search', {'q': self.task.title}).json()['workspace'], self.workspace.name)
        self.assertEqual(self.api('global_search', {'q': self.task.title}, workspace=self.personal).json()['total'], 0)

    def test_search_recent_is_rechecked_when_access_changes(self):
        self.client.get(scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/tasks/{self.task.work_item.key}/'))
        self.assertIn(self.task.title, json.dumps(self.api('global_search', {'recent': '1'}).json()))
        self.space.visibility = 'private'; self.space.private_owner = self.owner; self.space.save()
        self.assertNotIn(self.task.title, json.dumps(self.api('global_search', {'recent': '1'}).json()))

    def test_inbox_is_typed_with_same_items_and_tokens_as_legacy(self):
        typed = self.api().json()
        legacy = self.client.get(reverse('notifications'), HTTP_X_REQUESTED_WITH='XMLHttpRequest').json()
        self.assertNotIn('html', typed)
        self.assertEqual(typed['total'], legacy['total'])
        self.assertEqual(typed['unread_count'], legacy['unread_count'])
        self.assertEqual(typed['items'][0]['key'], f'spaces:{self.comment.pk}')
        self.assertNotIn('pending_invitation_count', typed)
        for item in typed['items']:
            self.assertIn('created_at', item)
            self.assertIn('actor_avatar', item)
            self.assertIn('details', item)
            self.assertNotIn('is_invitation', item)
            self.assertIn(f'data-notification-key="{item["key"]}"', legacy['html'])
        self.assertTrue(typed['snapshot'])
        self.assertNotIn(f'spaces:{self.secret.pk}', [item['key'] for item in typed['items']])
        self.assertCountEqual([w['id'] for w in typed['workplaces']], [str(self.workspace.pk), str(self.personal.pk)])

    def test_inbox_groups_comments_mentions_and_reminders_by_local_day(self):
        morning = timezone.localtime().replace(hour=0, minute=5) - timedelta(days=2)
        self.task.assignee = self.member
        self.task.reminder_at = morning
        self.task.save()
        reminder = SpaceTaskReminder.objects.create(task=self.task, recipient=self.member, scheduled_at=morning)
        mention = self.task.activities.create(
            actor=self.owner, kind='comment', metadata={'mentions': [{'user_id': self.member.pk}]},
        )
        SpaceTaskActivity.objects.filter(pk=self.comment.pk).update(created_at=morning)
        SpaceTaskReminder.objects.filter(pk=reminder.pk).update(created_at=morning + timedelta(hours=8))
        SpaceTaskActivity.objects.filter(pk=mention.pk).update(created_at=morning + timedelta(hours=12))

        items = self.api().json()['items']
        self.assertEqual([item['event_type'] for item in items], ['mention', 'reminder', 'comment'])
        self.assertEqual({item['space_label'] for item in items}, {self.space.name})
        self.assertEqual(len({item['group_label'] for item in items}), 1)

    def test_unread_tab_counts_only_active_items_in_selected_workspace_across_views(self):
        self.task.assignee = self.member
        self.task.reminder_at = timezone.now() - timedelta(minutes=5)
        self.task.save()
        make_task(user=self.member, workplace=self.personal, title='Osobiste', reminder_at=self.task.reminder_at)
        archived = self.task.activities.create(actor=self.owner, kind='comment')
        NotificationState.objects.create(user=self.member, space_activity=archived, is_archived=True, is_read=False)

        for view, filtered in [('all', 2), ('unread', 2), ('mentions', 0), ('reminders', 1), ('archived', 1)]:
            with self.subTest(view=view):
                page = self.api(params={'view': view, 'workspace': self.workspace.pk}).json()
                self.assertEqual(page['unread_count'], 3)
                self.assertEqual(page['workspace_unread_count'], 2)
                self.assertEqual(page['filtered_unread_count'], filtered)
        self.assertEqual(self.api(params={'view': 'mentions'}).json()['workspace_unread_count'], 3)
        self.action('read')
        self.assertEqual(self.api(params={'workspace': self.workspace.pk}).json()['workspace_unread_count'], 1)

    def test_foreign_workspace_filters_and_revoked_context_are_denied(self):
        self.assertEqual(self.api(params={'workspace': self.foreign.pk}).status_code, 404)
        self.membership.delete()
        self.assertEqual(self.api('global_search', {'q': 'Szukane'}).status_code, 403)
        self.assertEqual(self.api().status_code, 403)
        response = self.api(workspace=self.personal)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(f'spaces:{self.comment.pk}', [item['key'] for item in response.json()['items']])

    def test_all_filters_validate_and_mentions_use_actual_metadata(self):
        for view in ('all', 'unread', 'reminders', 'mentions', 'following', 'archived'):
            self.assertEqual(self.api(params={'view': view}).status_code, 200)
        self.assertEqual(self.api(params={'view': 'bad'}).status_code, 400)
        self.assertEqual(self.api(params={'view': 'invitations'}).status_code, 400)
        self.comment.metadata = {'mentions': [{'user_id': self.member.pk}]}; self.comment.save()
        self.assertEqual(self.api(params={'view': 'mentions'}).json()['items'][0]['key'], f'spaces:{self.comment.pk}')
        self.assertEqual(self.api(params={'view': 'following'}).json()['total'], 0)

    def test_cursor_paginates_stably_and_rejects_other_filters_and_viewers(self):
        for i in range(DASHBOARD_NOTIFICATION_LIMIT + 2):
            SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', message=f'Komentarz {i}')
        first = self.api().json()
        self.assertTrue(first['next_cursor'])
        self.assertEqual(len(first['items']), DASHBOARD_NOTIFICATION_LIMIT)
        self.assertEqual(first['total'], DASHBOARD_NOTIFICATION_LIMIT + 3)
        second = self.api(params={'cursor': first['next_cursor']}).json()
        self.assertEqual(len(second['items']), 3)
        self.assertFalse(second['next_cursor'])
        self.assertFalse(set(i['key'] for i in first['items']) & set(i['key'] for i in second['items']))
        self.assertEqual(self.api(params={'cursor': first['next_cursor'], 'view': 'unread'}).status_code, 400)
        self.client.force_login(self.owner)
        self.assertEqual(self.api(params={'cursor': first['next_cursor']}).status_code, 400)

    def test_read_archive_restore_unread_and_delete_are_personal(self):
        for action in ('read', 'unread', 'archive'):
            self.assertEqual(self.action(action).status_code, 200)
        archived = self.api(params={'view': 'archived'}).json()
        self.assertEqual(archived['items'][0]['key'], f'spaces:{self.comment.pk}')
        self.assertEqual(self.action('restore').status_code, 200)
        self.assertEqual(self.action('delete').status_code, 200)
        self.assertEqual(self.action('delete').status_code, 200)
        self.assertEqual(self.action('read').status_code, 404)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.comment.pk).exists())
        self.assertFalse(NotificationState.objects.filter(user=self.owner, space_activity=self.comment).exists())

    def test_private_and_history_items_cannot_be_mutated(self):
        for key in (f'spaces:{self.secret.pk}', f'spaces:{self.task.activities.filter(kind="system").first().pk}'):
            self.assertEqual(self.action('read', key=key).status_code, 404)

    def test_retired_invitation_keys_cannot_be_mutated(self):
        for action in ('read', 'unread', 'archive', 'restore', 'delete'):
            self.assertEqual(self.action(action, key='workplace:1').status_code, 404)
        self.assertFalse(NotificationState.objects.exists())
        self.assertEqual(self.api().json()['total'], 1)

    def test_bulk_read_snapshot_excludes_newer_items(self):
        snapshot = self.api(params={'view': 'unread'}).json()['snapshot']
        newer = SpaceTaskActivity.objects.create(task=self.task, actor=self.owner, kind='comment', message='Nowy po otwarciu')
        self.assertEqual(self.action('read_all', snapshot=snapshot).status_code, 200)
        unread = self.api(params={'view': 'unread'}).json()
        self.assertEqual([item['key'] for item in unread['items']], [f'spaces:{newer.pk}'])

    def test_bulk_delete_uses_filtered_snapshot_and_rejects_tampering(self):
        self.assertEqual(self.action('delete_all', snapshot='bad').status_code, 400)
        self.task.assignee = self.member
        self.task.reminder_at = timezone.now() - timedelta(minutes=1)
        self.task.save(update_fields=['assignee', 'reminder_at'])
        reminders = self.api(params={'view': 'reminders'}).json()
        self.assertEqual(reminders['total'], 1)
        snapshot = reminders['snapshot']
        self.assertEqual(self.action('delete_all', snapshot=snapshot).status_code, 200)
        self.assertEqual(self.api().json()['total'], 1)
        self.assertTrue(SpaceTaskActivity.objects.filter(pk=self.comment.pk).exists())
        self.assertFalse(NotificationState.objects.filter(user=self.member, space_activity=self.comment).exists())
        self.assertTrue(NotificationState.objects.get(user=self.member, space_reminder__task=self.task).is_deleted)

    def test_reminder_uses_current_domain_and_summary_is_json(self):
        self.task.assignee = self.member
        self.task.reminder_at = timezone.now() - timedelta(minutes=1)
        self.task.save()
        reminders = self.api(params={'view': 'reminders'}).json()
        self.assertEqual(reminders['total'], 1)
        self.assertTrue(reminders['items'][0]['key'].startswith('space-reminders:'))
        summary = self.api(params={'summary': '1'})
        self.assertEqual(summary.status_code, 200)
        self.assertNotIn('html', summary.json())
        self.assertNotIn('pending_invitation_count', summary.json())
        self.assertEqual(summary['Cache-Control'], 'no-store')
