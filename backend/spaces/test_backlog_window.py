"""Backlog group loading through the HTML and React endpoints."""
from datetime import date
from html import unescape
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from django.contrib.auth import get_user_model
from django.test import TestCase

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path
from .models import SpaceMembership, SpaceTask, Sprint, WorkItem
from .testing import analyze_task_fixture, make_space


class BacklogWindowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='backlog-window-owner', email='backlog-owner@example.test')
        cls.member = get_user_model().objects.create_user(username='backlog-window-member', email='backlog-member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Backlog')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Backlog', template='scrum',
                               visibility='private', private_owner=cls.owner)
        SpaceMembership.objects.create(space=cls.space, user=cls.member)
        cls.active, cls.planned, cls.finished, cls.closed = [Sprint.objects.create(
            space=cls.space, name=name, state=state, start_on=date(2026, 10, 1), end_on=date(2026, 10, 31),
        ) for name, state in [('Aktywny', 'active'), ('Planowany', 'planned'), ('Ukończone zadania', 'planned'), ('Zakończony', 'closed')]]
        cls.tasks = {}
        for sprint, total in [(None, 121), (cls.active, 51), (cls.planned, 3), (cls.finished, 2), (cls.closed, 1)]:
            cls.tasks[getattr(sprint, 'pk', None)] = tasks = [SpaceTask.objects.create(
                space=cls.space, created_by=cls.owner, title=f'Praca {index:03}',
                status='closed' if sprint == cls.finished else 'new',
                priority='high' if index % 2 == 0 else 'low', assignee=cls.member if index % 3 == 0 else None,
            ) for index in range(total)]
            WorkItem.objects.filter(task__in=tasks).update(sprint=sprint, in_backlog=sprint is None)
        hidden = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Praca ukryta',
                                         visibility='private', private_owner=cls.owner, assignee=cls.member)
        child = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Praca ukryty rodzic', parent=hidden)
        cls.hidden_ids = {hidden.pk, child.pk}
        WorkItem.objects.filter(task_id__in=cls.hidden_ids).update(rank=0)
        cls.other_workspace = create_workplace_for_user(cls.owner, 'Drugi backlog')
        WorkplaceMembership.objects.create(workplace=cls.other_workspace, user=cls.member)
        other = make_space(user=cls.owner, workplace=cls.other_workspace, name='Backlog', slug=cls.space.slug)
        cls.foreign = SpaceTask.objects.create(space=other, created_by=cls.owner, title='Obcy Workspace')
        analyze_task_fixture()

    def setUp(self):
        self.client.force_login(self.member)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()

    def url(self, scoped=True, **params):
        path = (scoped_workplace_app_path(self.workspace, 'space', self.space.slug + '/')
                if scoped else f'/space/{self.space.slug}/')
        return path + '?' + urlencode({'view': 'backlog', **params}, doseq=True)

    def page(self, url=None, *, scoped=True, **params):
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'
        response = self.client.get(api, {'url': url or self.url(scoped, **params)}, follow=True)
        self.assertEqual(response.status_code, 200)
        return response.json()['data']

    def group_ids(self, data, sprint=None):
        return [item['task_id'] for item in data['items'] if item['sprint_id'] == getattr(sprint, 'pk', None)]

    def sprint_data(self, data, sprint):
        return next(row for row in data['sprints'] if row['id'] == sprint.pk)

    def test_html_and_api_load_fifty_per_group_after_acl(self):
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                data = self.page(scoped=scoped, page=99)
                self.assertIsNone(data['pagination'])
                self.assertEqual(data['item_count'], 175)
                self.assertEqual((data['backlog_pagination']['end'], data['backlog_totals']['total']), (50, 121))
                active = self.sprint_data(data, self.active)
                self.assertEqual((active['pagination']['end'], active['planning']['total']), (50, 51))
                self.assertTrue(active['pagination']['next'])
                planned = self.sprint_data(data, self.planned)['pagination']
                self.assertEqual((planned['end'], planned['next']), (3, ''))
                finished = self.sprint_data(data, self.finished)
                self.assertEqual((finished['pagination']['end'], finished['pagination']['next']), (0, ''))
                self.assertEqual((finished['planning']['total'], finished['planning']['finished']), (2, 2))
                self.assertNotIn(self.closed.pk, [sprint['id'] for sprint in data['sprints']])
                self.assertEqual(self.group_ids(data), [task.pk for task in self.tasks[None][:50]])
                self.assertFalse(self.hidden_ids.intersection(item['task_id'] for item in data['items']))
                self.assertNotIn(self.foreign.pk, [item['task_id'] for item in data['items']])
                response = self.client.get(self.url(scoped, page=99), follow=True)
                self.assertIsNone(response.context['page'])
                self.assertEqual(len(response.context['items']), 103)
                self.assertContains(response, 'Zadania (<span data-toolbar-list-count-value>175</span>)')
                self.assertContains(response, '1–50 z 51')
                self.assertContains(response, '1–50 z 121')

    def test_pages_reach_every_item_once_beyond_one_hundred(self):
        data = self.page(page=2)
        seen = []
        for number, length in enumerate((50, 50, 21), 1):
            with self.subTest(page=number):
                pagination = data['backlog_pagination']
                self.assertEqual(pagination['page'], number)
                self.assertEqual(len(self.group_ids(data)), length)
                seen.extend(self.group_ids(data))
                self.assertEqual(len(self.group_ids(data, self.active)), 50)
                if number == 3:
                    self.assertEqual(pagination['next'], '')
                else:
                    self.assertNotIn('page', parse_qs(urlsplit(pagination['next']).query))
                    data = self.page(pagination['next'])
        self.assertEqual(seen, [task.pk for task in self.tasks[None]])
        self.assertEqual(self.group_ids(self.page(pagination['previous'])), seen[50:100])

    def test_group_pages_are_independent_and_links_preserve_scope_filters_and_sort(self):
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                data = self.page(scoped=scoped, backlog_page_backlog=2, q='Praca', sort='title_desc', page=2)
                target = self.sprint_data(data, self.active)['pagination']['next']
                self.assertEqual(urlsplit(target).path, urlsplit(self.url()).path)
                self.assertEqual(parse_qs(urlsplit(target).query), {
                    'view': ['backlog'], 'backlog_page_backlog': ['2'], 'q': ['Praca'], 'sort': ['title_desc'],
                    f'backlog_page_sprint_{self.active.pk}': ['2'],
                })
                updated = self.page(target, scoped=scoped)
                self.assertEqual(self.group_ids(updated), [task.pk for task in reversed(self.tasks[None])][50:100])
                self.assertEqual(self.group_ids(updated, self.active), [self.tasks[self.active.pk][0].pk])
                self.assertEqual(self.sprint_data(updated, self.active)['pagination']['next'], '')
                again = self.page(updated['backlog_pagination']['next'], scoped=scoped)
                self.assertEqual(len(self.group_ids(again)), 21)
                self.assertEqual(self.sprint_data(again, self.active)['pagination']['page'], 2)

    def test_filters_apply_before_group_counts_and_pages(self):
        data = self.page(q='Praca', priority='high', assignee='me', sort='title_desc')
        expected = [task.pk for index, task in reversed(list(enumerate(self.tasks[None]))) if index % 6 == 0]
        self.assertEqual(data['backlog_totals']['total'], 21)
        self.assertEqual(self.group_ids(data), expected)
        self.assertEqual(self.sprint_data(data, self.active)['pagination']['count'], 9)
        self.assertEqual(data['backlog_pagination']['next'], '')
        empty = self.page(q='Nieistniejący wynik', backlog_page_backlog=1000)
        self.assertEqual(empty['items'], [])
        self.assertEqual(empty['backlog_pagination']['count'], 0)
        self.assertEqual(empty['backlog_pagination']['next'], '')
        self.assertEqual(empty['backlog_totals']['total'], 0)

    def test_native_empty_states_name_active_blocked_filter(self):
        blocked_query = {'blocked': ['yes', 'invalid']}
        backlog = self.client.get(self.url(**blocked_query))
        self.assertContains(backlog, 'Brak zadań pasujących do filtrów.')
        self.assertContains(backlog, 'Nie znaleziono zadań do zaplanowania.')
        self.assertNotContains(backlog, 'Backlog jest pusty.')
        task_list = self.client.get(self.url(view='list', **blocked_query))
        self.assertContains(task_list, 'Nie znaleziono zadań.')
        self.assertContains(task_list, 'tasks-empty-state--text-only')
        self.assertNotContains(task_list, 'tasks-empty-state__illustration--tasks')
        self.assertNotContains(task_list, 'Nie ma jeszcze zadań.')

    def test_malformed_and_huge_pages_are_bounded_by_visible_group_total(self):
        for value, expected in [('', 1), ('bad', 1), ('-10', 1), ('1.5', 1), ('١٠٠', 1),
                                ('0', 1), ('19', 3), ('2', 2), ('00002', 2), ('9' * 5000, 3)]:
            with self.subTest(value=value[:20]):
                data = self.page(backlog_page_backlog=value, page=2)
                self.assertEqual(data['backlog_pagination']['page'], expected)
                self.assertEqual(len(self.group_ids(data, self.active)), 50)
        data = self.page(**{f'backlog_page_sprint_{self.active.pk}': '9' * 5000})
        self.assertEqual(self.sprint_data(data, self.active)['pagination']['page'], 2)
        self.assertEqual(data['backlog_pagination']['page'], 1)
        params = parse_qs(urlsplit(data['backlog_pagination']['next']).query)
        self.assertEqual(params[f'backlog_page_sprint_{self.active.pk}'], ['2'])

    def test_kanban_does_not_load_board_items(self):
        self.space.template = 'kanban'
        self.space.save(update_fields=['template'])
        WorkItem.objects.filter(task=self.tasks[None][0]).update(in_backlog=False)
        data = self.page(backlog_page_backlog=9999)
        self.assertEqual(data['backlog_totals']['total'], 120)
        self.assertEqual(self.group_ids(data), [task.pk for task in self.tasks[None][101:]])
        self.assertEqual(len(data['items']), 20)

    def test_revoked_membership_cannot_expand_groups(self):
        SpaceMembership.objects.filter(space=self.space, user=self.member).delete()
        for scoped in (True, False):
            api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'
            response = self.client.get(api, {'url': self.url(scoped, backlog_page_backlog=9999)}, follow=True)
            self.assertEqual(response.status_code, 404)

    def test_sort_and_filter_links_reset_both_sets_of_limits(self):
        response = self.client.get(self.url(backlog_page_backlog=2, board_limit_new=100,
                                           **{f'backlog_page_sprint_{self.active.pk}': 2},
                                           sort='title_desc', priority=['high', 'low'], q='Praca'))
        for label in ('Tytuł · rosnąco', 'Wyczyść wszystkie filtry'):
            match = re.search(r'href="([^"]+)">' + re.escape(label) + r'</a>', response.content.decode())
            self.assertIsNotNone(match)
            params = parse_qs(urlsplit(unescape(match.group(1))).query)
            self.assertFalse(any(key.startswith(('backlog_page_', 'board_limit_')) for key in params))
            self.assertEqual(params['q'], ['Praca'])
            if label == 'Tytuł · rosnąco':
                self.assertEqual(params['priority'], ['high', 'low'])
            else:
                self.assertNotIn('priority', params)

    def test_create_and_planning_urls_keep_loaded_groups_without_stale_page(self):
        data = self.page(backlog_page_backlog=2, page=2, q='Praca',
                         **{f'backlog_page_sprint_{self.active.pk}': 2})
        expected = {'view': ['backlog'], 'backlog_page_backlog': ['2'], 'q': ['Praca'],
                    f'backlog_page_sprint_{self.active.pk}': ['2']}
        for key in ('create_item_url', 'backlog_create_url', 'bulk_plan_url', 'sprint_create_url'):
            self.assertEqual(parse_qs(urlsplit(data[key]).query), expected)
