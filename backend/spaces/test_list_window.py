"""Task view loading through the real HTML and React page endpoints."""
from datetime import date, datetime, timedelta
from html import unescape
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from django.contrib.auth import get_user_model
from django.db import connection
from django.utils import timezone
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path
from .models import SpaceMembership, SpaceTask, Sprint, WorkItem
from .testing import analyze_task_fixture, make_space


class ListWindowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='list-window-owner', email='list-owner@example.test')
        cls.member = get_user_model().objects.create_user(username='list-window-member', email='list-member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Lista zadań')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Lista', template='scrum',
                               visibility='private', private_owner=cls.owner)
        SpaceMembership.objects.create(space=cls.space, user=cls.member)
        cls.tasks = {}
        for status, total in [('new', 121), ('in_progress', 51), ('resolved', 20), ('reopened', 1)]:
            cls.tasks[status] = [SpaceTask.objects.create(
                space=cls.space, created_by=cls.owner, title=f'Praca {status} {index:03}', status=status,
                priority='high' if index % 2 == 0 else 'low', assignee=cls.member if index % 3 == 0 else None,
            ) for index in range(total)]
        hidden = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Praca ukryta',
                                          visibility='private', private_owner=cls.owner, assignee=cls.member)
        child = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Praca ukryty rodzic', parent=hidden)
        cls.hidden_ids = {hidden.pk, child.pk}
        cls.other_workspace = create_workplace_for_user(cls.owner, 'Druga lista')
        WorkplaceMembership.objects.create(workplace=cls.other_workspace, user=cls.member)
        cls.other_space = make_space(user=cls.owner, workplace=cls.other_workspace, name='Lista', slug=cls.space.slug)
        cls.foreign = SpaceTask.objects.create(space=cls.other_space, created_by=cls.owner, title='Obcy Workspace')
        analyze_task_fixture()

    def setUp(self):
        self.client.force_login(self.member)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()

    def url(self, scoped=True, **params):
        path = (scoped_workplace_app_path(self.workspace, 'space', self.space.slug + '/')
                if scoped else f'/space/{self.space.slug}/')
        return path + '?' + urlencode({'view': 'list', **params}, doseq=True)

    def page(self, url=None, *, scoped=True, **params):
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'
        response = self.client.get(api, {'url': url or self.url(scoped, **params)}, follow=True)
        self.assertEqual(response.status_code, 200)
        return response.json()['data']

    def columns(self, data):
        return {column['key']: column for column in data['columns']}

    def group_ids(self, data, status='new'):
        return [item['task_id'] for item in data['items'] if item['status'] == status]

    def test_html_and_api_page_fifty_in_total_with_full_visible_counts(self):
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                response = self.client.get(self.url(scoped), follow=True)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.context['page'].number, 1)
                self.assertEqual(len(response.context['items']), 50)
                self.assertTrue(all(item.space is response.context['space'] for item in response.context['items']))
                self.assertContains(response, 'Zadania (<span data-toolbar-list-count-value>193</span>)')
                self.assertContains(response, '1–50 z 193')
                for column in response.context['columns']:
                    self.assertEqual(column['count'], len(self.tasks.get(column['key'], [])))
                data = self.page(scoped=scoped)
                self.assertEqual(data['pagination']['total_pages'], 4)
                self.assertEqual(data['stats']['all'], 193)
                self.assertEqual(data['item_count'], 193)
                self.assertEqual(len(data['items']), 50)
                self.assertFalse(self.hidden_ids.intersection(item['task_id'] for item in data['items']))
                self.assertNotIn(self.foreign.pk, [item['task_id'] for item in data['items']])

    def test_statistics_and_pagination_share_the_filtered_scope_before_board_restrictions(self):
        past = timezone.now() - timedelta(days=1)
        for status, points in [('closed', 5), ('new', 3), ('in_progress', None)]:
            task = SpaceTask.objects.create(space=self.space, created_by=self.owner, status=status,
                                            title=f'Pomiar {status}', due_at=past)
            item = task.work_item
            item.points = points
            item.save(update_fields=['points'])
        for view in ('list', 'timeline', 'board', 'backlog'):
            with self.subTest(view=view):
                with CaptureQueriesContext(connection) as queries:
                    data = self.page(view=view, q='Pomiar')
                self.assertEqual(data['stats'], {'all': 3, 'closed': 1, 'overdue': 2, 'points': 8})
                if view in ('list', 'timeline'):
                    self.assertEqual(data['pagination']['count'], 3)
                    table = connection.ops.quote_name(WorkItem._meta.db_table)
                    self.assertFalse(any(q['sql'].startswith('SELECT COUNT(*)') and f'FROM {table} ' in q['sql']
                                         for q in queries))
                else:
                    self.assertEqual(data['item_count'], 0 if view == 'board' else 2)

    def test_numbered_pages_cover_only_requested_ranges_in_list_and_timeline(self):
        for view in ('list', 'timeline'):
            with self.subTest(view=view):
                data = self.page(view=view, sort='number_desc', q='Praca new')
                seen = []
                for number, length in enumerate((50, 50, 21), 1):
                    self.assertEqual(len(data['items']), length)
                    seen.extend(self.group_ids(data))
                    page = data['pagination']
                    self.assertEqual(page['page'], number)
                    self.assertEqual(page['start'], 50 * (number - 1) + 1)
                    self.assertEqual(page['end'], len(seen))
                    if number < 3:
                        self.assertEqual(parse_qs(urlsplit(page['next']).query), {
                            'view': [view], 'sort': ['number_desc'], 'q': ['Praca new'], 'page': [str(number + 1)]})
                        data = self.page(page['next'])
                    else:
                        self.assertEqual(page['next'], '')
                self.assertEqual(seen, [task.pk for task in reversed(self.tasks['new'])])
                self.assertEqual(self.group_ids(self.page(page['previous'])), seen[50:100])
                self.assertEqual(self.group_ids(self.page(view=view, sort='number_desc', q='Praca new', page=99)), seen[100:])

    def test_board_expansion_is_independent_and_preserves_filters_and_sort(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        WorkItem.objects.filter(space=self.space).update(in_backlog=False)
        data = self.page(view='board', sort='title_desc', q='Praca', page=2)
        for key, loaded, other in [('new', 100, 50), ('in_progress', 51, 100), ('new', 121, 51)]:
            target = self.columns(data)[key]['more_url']
            params = parse_qs(urlsplit(target).query)
            self.assertNotIn('page', params)
            self.assertEqual(params['view'], ['board'])
            self.assertEqual(params['sort'], ['title_desc'])
            self.assertEqual(params['q'], ['Praca'])
            data = self.page(target)
            self.assertEqual(self.group_ids(data, key), [task.pk for task in reversed(self.tasks[key])][:loaded])
            self.assertEqual(len(self.group_ids(data, 'new' if key == 'in_progress' else 'in_progress')), other)
        self.assertTrue(all(not column['more_url'] for column in data['columns']))
        self.assertEqual(len(data['items']), 193)

    def test_counts_and_rows_use_combined_filters_and_stable_sort(self):
        data = self.page(priority='high', assignee='me', q='Praca', sort='number_desc')
        expected_count = 0
        for status, tasks in self.tasks.items():
            filtered = [task for index, task in enumerate(tasks) if index % 6 == 0]
            expected_count += len(filtered)
            column = self.columns(data)[status]
            self.assertEqual(column['count'], len(filtered))
            self.assertEqual(self.group_ids(data, status), [task.pk for task in reversed(filtered)])
        self.assertEqual(data['item_count'], expected_count)
        empty = self.page(q='Brak takiego zadania', list_limit_new=80)
        self.assertEqual(empty['item_count'], 0)
        self.assertEqual(empty['items'], [])
        self.assertTrue(all(column['count'] == 0 and 'more_url' not in column for column in empty['columns']))

    def test_pagination_and_task_actions_preserve_repeated_filters(self):
        filters = {'status': ['new', 'in_progress'], 'priority': ['high', 'low']}
        data = self.page(sort='number_desc', **filters)
        self.assertEqual(data['item_count'], 172)
        target = data['pagination']['next']
        for url in (target, data['items'][0]['action_url'], data['items'][0]['edit_url']):
            params = parse_qs(urlsplit(url).query)
            for key, values in filters.items():
                self.assertEqual(params[key], values)
            self.assertEqual(params['sort'], ['number_desc'])
        more = self.page(target)
        self.assertEqual(more['filter_values'], data['filter_values'])
        self.assertTrue({row['id'] for row in more['items']}.isdisjoint(row['id'] for row in data['items']))

    def test_invalid_and_oversized_board_limits_are_bounded_by_visible_rows(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        WorkItem.objects.filter(space=self.space).update(in_backlog=False)
        for value in ('', '-1', '0', '5', 'abc', '20.5', '９９', '0' * 200):
            with self.subTest(value=value):
                data = self.page(view='board', board_limit_new=value, page=2)
                self.assertEqual(self.group_ids(data), [task.pk for task in self.tasks['new'][:50]])
        for value in ('9999999999999999999999999999999', '0' * 200 + '150'):
            with self.subTest(value=value):
                data = self.page(view='board', board_limit_new=value)
                self.assertEqual(self.group_ids(data), [task.pk for task in self.tasks['new']])
                self.assertEqual(self.columns(data)['new']['more_url'], '')

    def test_loading_again_rechecks_private_task_parent_and_space_access(self):
        data = self.page()
        target = data['pagination']['next']
        task = self.tasks['new'][0]
        task.visibility, task.private_owner = 'private', self.owner
        task.save(update_fields=['visibility', 'private_owner'])
        data = self.page(target)
        self.assertEqual(self.columns(data)['new']['count'], 120)
        self.assertEqual(self.group_ids(data), [item.pk for item in self.tasks['new'][51:101]])
        SpaceMembership.objects.filter(space=self.space, user=self.member).delete()
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        self.assertEqual(self.client.get(api, {'url': target}).status_code, 404)

    def test_same_slug_in_another_workspace_keeps_its_own_counts(self):
        api = scoped_workplace_app_path(self.other_workspace, 'api', 'v1/page/')
        target = scoped_workplace_app_path(self.other_workspace, 'space', self.other_space.slug + '/')
        response = self.client.get(api, {'url': target + '?view=list&list_limit_new=100'})
        self.assertEqual(response.status_code, 200)
        data = response.json()['data']
        self.assertEqual(self.group_ids(data), [self.foreign.pk])
        self.assertEqual(self.columns(data)['new']['count'], 1)
        self.assertEqual(data['item_count'], 1)

    def test_create_and_task_urls_preserve_numbered_list_context(self):
        data = self.page(page=2, sort='number_desc', q='Praca')
        expected = {'view': ['list'], 'page': ['2'],
                    'sort': ['number_desc'], 'q': ['Praca']}
        self.assertEqual(parse_qs(urlsplit(data['create_item_url']).query), expected)
        for key in ('url', 'edit_url', 'action_url'):
            self.assertEqual(parse_qs(urlsplit(data['items'][0][key]).query), expected)
        response = self.client.post(data['create_item_url'], {'title': 'Praca nowa', 'description': '',
            'priority': 'none', 'work_type': 'task', 'status': 'new'}, HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['saved'])
        self.assertEqual(parse_qs(urlsplit(response.json()['url']).query), expected)

    def test_board_loads_fifty_per_column_even_with_stale_page(self):
        sprint = Sprint.objects.create(space=self.space, name='Aktywny', state='active',
                                       start_on=date(2026, 10, 1), end_on=date(2026, 10, 31))
        WorkItem.objects.filter(space=self.space).update(sprint=sprint, in_backlog=False)
        expected = {task.pk for tasks in self.tasks.values() for task in tasks[:50]}
        for template in ('scrum', 'kanban'):
            self.space.template = template
            self.space.save(update_fields=['template'])
            for scoped in (True, False):
                with self.subTest(template=template, scoped=scoped):
                    data = self.page(scoped=scoped, view='board', page=2, list_limit_new=20)
                    self.assertIsNone(data['pagination'])
                    self.assertEqual({item['task_id'] for item in data['items']}, expected)
                    self.assertEqual(len(data['items']), 121)
                    self.assertEqual(self.columns(data)['new']['count'], 121)
                    self.assertEqual(self.columns(data)['new']['loaded_count'], 50)
                    self.assertTrue(self.columns(data)['new']['more_url'])
                    response = self.client.get(self.url(scoped, view='board', page=99), follow=True)
                    self.assertIsNone(response.context['page'])
                    self.assertEqual({item.task_id for item in response.context['items']}, expected)
                    self.assertContains(response, 'data-work-card', count=121)
                    self.assertContains(response, '(50 / 121)')
                    self.assertContains(response, '(50 / 51)')
                    self.assertNotContains(response, 'work-pagination')
                    self.assertNotContains(response, 'WIP:')
                    self.assertNotContains(response, 'W etapie')

    def test_board_and_list_render_the_same_assignee_and_due_date(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        task = self.tasks['new'][0]
        task.due_at = timezone.make_aware(datetime(2026, 12, 16, 12))
        task.save(update_fields=['due_at'])
        for view in ('list', 'board'):
            with self.subTest(view=view):
                response = self.client.get(self.url(view=view, q=task.title))
                self.assertContains(response, f'<span class="work-assignee-name">{self.member.email}</span>')
                self.assertContains(response, '>16 gru</time>')
                self.assertContains(response, f'<span class="tasks-row-title-text">{task.title}</span>')

    def test_board_keeps_filters_and_sort_and_has_no_footer_when_empty(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        WorkItem.objects.filter(space=self.space).update(in_backlog=False)
        data = self.page(view='board', page=2, q='Praca new', sort='title_desc')
        self.assertEqual(self.group_ids(data), [task.pk for task in reversed(self.tasks['new'])][:50])
        self.assertEqual(self.columns(data)['new']['count'], 121)
        self.assertEqual(data['item_count'], 121)
        self.assertTrue(all(item['status'] == 'new' for item in data['items']))
        empty = self.page(view='board', page=2, q='Brak takiego zadania')
        self.assertEqual(empty['items'], [])
        self.assertEqual(empty['item_count'], 0)
        self.assertIsNone(empty['pagination'])
        response = self.client.get(self.url(view='board', page=2, q='Brak takiego zadania'))
        self.assertNotContains(response, 'work-pagination')

    def test_timeline_page_counts_and_acl(self):
        WorkItem.objects.filter(space=self.space).update(start_at=timezone.make_aware(datetime(2026, 10, 1)))
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                data = self.page(scoped=scoped, view='timeline', timeline_limit=120, page=2)
                self.assertEqual(data['pagination']['page'], 2)
                self.assertEqual(len(data['items']), 50)
                self.assertEqual(data['timeline']['count'], 193)
                self.assertEqual(data['stats']['all'], 193)
                task_ids = [item['task_id'] for item in data['items']]
                self.assertFalse(self.hidden_ids.intersection(task_ids))
                self.assertNotIn(self.foreign.pk, task_ids)
                response = self.client.get(self.url(scoped, view='timeline', page=2), follow=True)
                self.assertEqual(response.context['page'].number, 2)
                self.assertEqual(len(response.context['items']), 50)
                self.assertContains(response, '51–100 z 193')

    def test_no_pager_for_small_or_empty_results(self):
        for query, count in [('Praca resolved', 20), ('Brak takiego zadania', 0)]:
            for view in ('list', 'timeline'):
                with self.subTest(query=query, view=view):
                    data = self.page(view=view, q=query, page=100)
                    self.assertEqual(data['pagination']['count'], count)
                    self.assertEqual(data['pagination']['page'], 1)
                    self.assertEqual(len(data['items']), count)
                    response = self.client.get(self.url(view=view, q=query, page=100))
                    self.assertNotContains(response, 'class="app-pagination"')

    def test_timeline_and_board_recheck_access(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        WorkItem.objects.filter(space=self.space).update(in_backlog=False)
        board = self.page(view='board', sort='number_asc')
        timeline = self.page(view='timeline', sort='number_asc')
        task = self.tasks['new'][0]
        task.visibility, task.private_owner = 'private', self.owner
        task.save(update_fields=['visibility', 'private_owner'])
        data = self.page(timeline['pagination']['next'])
        self.assertEqual(data['timeline']['count'], 192)
        self.assertEqual([item['task_id'] for item in data['items']], [task.pk for task in self.tasks['new'][51:101]])
        target = self.columns(board)['new']['more_url']
        data = self.page(target)
        self.assertEqual(self.columns(data)['new']['count'], 120)
        self.assertEqual(self.group_ids(data), [task.pk for task in self.tasks['new'][1:101]])
        SpaceMembership.objects.filter(space=self.space, user=self.member).delete()
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        for link in (target, timeline['pagination']['next']):
            self.assertEqual(self.client.get(api, {'url': link}).status_code, 404)

    def test_html_sort_and_filter_links_restart_pagination_without_javascript(self):
        for view in ('list', 'timeline', 'board'):
            response = self.client.get(self.url(view=view, page=2, board_limit_new=100, timeline_limit=60,
                                               sort='title_desc', priority='high', q='Praca'))
            for label, expected_sort in [('Tytuł · rosnąco', 'title_asc'), ('Wyczyść wszystkie filtry', 'title_desc')]:
                with self.subTest(label=label, view=view):
                    match = re.search(r'href="([^"]+)">' + re.escape(label) + r'</a>', response.content.decode())
                    self.assertIsNotNone(match)
                    href = unescape(match.group(1))
                    params = parse_qs(urlsplit(href).query)
                    self.assertTrue({'page', 'board_limit_new', 'timeline_limit'}.isdisjoint(params))
                    self.assertEqual(params['sort'], [expected_sort])
                    self.assertEqual(params['q'], ['Praca'])
                    refreshed = self.client.get(urlsplit(self.url()).path + href)
                    self.assertEqual(refreshed.status_code, 200)
                    if view != 'board':
                        self.assertEqual(len(refreshed.context['items']), 50)
                        self.assertEqual(refreshed.context['page'].number, 1)

        overview = self.client.get(self.url(view='overview', priority='high', list_limit_new=60))
        match = re.search(r'href="([^"]+)">Wyczyść wszystkie filtry</a>', overview.content.decode())
        self.assertIsNotNone(match)
        params = parse_qs(urlsplit(unescape(match.group(1))).query)
        self.assertEqual(params, {'view': ['overview']})
