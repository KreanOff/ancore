from datetime import UTC, datetime, time, timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from django.utils.html import escape

from spaces.models import SpaceTask, SpaceTaskWorkLog
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path
from .models import Dashboard, DashboardGadget, SavedTaskFilter


class PulpitWidgetDataTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='widget-owner', email='widget-owner@example.test')
        cls.viewer = users.objects.create_user(username='widget-viewer', email='widget-viewer@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Widżety pulpitu')
        cls.other = create_workplace_for_user(cls.owner, 'Inne dane widżetów')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.viewer)
        WorkplaceMembership.objects.create(workplace=cls.other, user=cls.viewer)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Przestrzeń publiczna', key='PUB')
        cls.private = make_space(user=cls.owner, workplace=cls.workspace, name='Sekretne źródło', key='SEC',
                                 visibility='private', private_owner=cls.owner)
        cls.foreign = make_space(user=cls.owner, workplace=cls.other, name='Inna Przestrzeń', key='OTH')
        cls.dashboard = Dashboard.objects.create(owner=cls.owner, created_by=cls.owner, workplace=cls.workspace,
                                                 name='Plan terminów', visibility='workspace')
        cls.upcoming = DashboardGadget.objects.create(dashboard=cls.dashboard, kind='upcoming')
        cls.overdue = DashboardGadget.objects.create(dashboard=cls.dashboard, kind='overdue')
        cls.priorities = DashboardGadget.objects.create(dashboard=cls.dashboard, kind='priorities')

    def setUp(self):
        self.client.force_login(self.viewer)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()
        # Midnight has passed in Warsaw while the UTC date is still yesterday.
        self.enterContext(timezone.override('Europe/Warsaw'))
        self.enterContext(patch('django.utils.timezone.now', return_value=datetime(2026, 1, 27, 23, 30, tzinfo=UTC)))
        self.today = timezone.localdate()

    def task(self, title, day=None, hour=12, minute=0, **fields):
        due = None
        if day is not None:
            due = timezone.make_aware(datetime.combine(self.today + timedelta(days=day), time(hour, minute)))
        return SpaceTask.objects.create(title=title, due_at=due, **{'space': self.space, 'created_by': self.owner, **fields})

    def path(self, scoped=False):
        suffix = f'{self.dashboard.slug}/'
        return scoped_workplace_app_path(self.workspace, 'dashboards', suffix) if scoped else '/dashboards/' + suffix

    def cards(self, scoped=False):
        endpoint = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'
        response = self.client.get(endpoint, {'url': self.path(scoped)})
        self.assertEqual(response.status_code, 200)
        return {card['kind']: card for column in response.json()['data']['columns'] for card in column}

    def entry(self, task):
        item = task.work_item
        url = scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/tasks/{item.key}/?view=list')
        return {'key': item.key, 'title': task.title, 'space': self.space.name, 'due': timezone.localdate(task.due_at).isoformat(), 'url': url}

    def test_date_windows_follow_local_calendar_dates_in_api_and_django_page(self):
        last_day = self.task('Koniec zakresu', 6, 23, 59)
        today = self.task('Spotkanie <wewnętrzne>', 0, 0, 15)
        yesterday = self.task('Wczorajszy termin', -1, 23, 59)
        earlier = self.task('Najstarszy termin', -4, status='reopened')
        self.task('Po końcu zakresu', 7, 0)
        self.task('Bez terminu')
        self.task('Zamknięte z terminem przyszłym', 1, status='closed')
        self.task('Zamknięte z terminem minionym', -2, status='closed')

        for scoped in (False, True):
            with self.subTest(scoped=scoped):
                cards = self.cards(scoped)
                self.assertEqual(cards['upcoming']['items'], [self.entry(today), self.entry(last_day)])
                self.assertEqual(cards['overdue']['items'], [self.entry(earlier), self.entry(yesterday)])
                response = self.client.get(self.path(scoped))
                self.assertContains(response, f'href="{self.entry(today)["url"]}"')
                self.assertContains(response, escape(today.title))
                self.assertContains(response, earlier.title)
                self.assertNotContains(response, 'Po końcu zakresu')

    def test_date_lists_limit_results_and_order_earliest_first(self):
        for kind, first_day in [('upcoming', 0), ('overdue', -7)]:
            for offset in range(5, -1, -1):
                self.task(f'{kind} {offset}', first_day + offset)
        cards = self.cards()
        for kind in ('upcoming', 'overdue'):
            self.assertEqual([row['title'] for row in cards[kind]['items']], [f'{kind} {offset}' for offset in range(5)])

    def test_workspace_viewer_sees_only_authorized_open_main_tasks(self):
        visible = self.task('Publiczny termin', 1, priority='urgent', assignee=self.viewer)
        self.task('Zaległy publiczny termin', -1, priority='high')
        self.task('Rozwiązane bez terminu', priority='medium', status='resolved')
        self.task('Zamknięte', priority='urgent', status='closed')
        self.task('Tajny tytuł', 0, priority='urgent', visibility='private', private_owner=self.owner, assignee=self.viewer)
        self.task('Tajna Przestrzeń', -1, priority='high', space=self.private, assignee=self.viewer)
        self.task('Tytuł z innego Workspace', -1, priority='high', space=self.foreign, assignee=self.viewer)
        self.task('Podzadanie widocznego zadania', 1, priority='urgent', parent=visible, assignee=self.viewer)
        self.upcoming.assignee = 'me'
        self.upcoming.save(update_fields=['assignee'])

        cards = self.cards(scoped=True)
        self.assertEqual(cards['upcoming']['items'], [self.entry(visible)])
        self.assertEqual([row['title'] for row in cards['overdue']['items']], ['Zaległy publiczny termin'])
        expected = {'urgent': 1, 'high': 1, 'medium': 1, 'low': 0, 'none': 0}
        self.assertCountEqual(cards['priorities']['priorities'],
                              [{'key': key, 'label': label, 'count': expected[key]} for key, label in SpaceTask.PRIORITY_CHOICES])

    def test_new_lists_metrics_and_daily_series_use_only_visible_main_tasks(self):
        for kind in ('my_tasks', 'due_today', 'space_load', 'weekly_flow'):
            DashboardGadget.objects.create(dashboard=self.dashboard, kind=kind)
        public = self.task('Widoczne zadanie na dziś', 0, assignee=self.viewer)
        self.task('Zamknięte dziś', 0, status='closed', assignee=self.viewer)
        self.task('Prywatne zadanie na dziś', 0, assignee=self.viewer,
                  visibility='private', private_owner=self.owner)
        self.task('Zadanie w prywatnej przestrzeni', 0, assignee=self.viewer, space=self.private)
        self.task('Zadanie w innym Workspace', 0, assignee=self.viewer, space=self.foreign)
        self.task('Podzadanie na dziś', 0, assignee=self.viewer, parent=public)
        self.task('Wczorajsze zadanie', -1, 23, 59, assignee=self.viewer)
        self.task('Jutrzejsze zadanie', 1, 0)

        cards = self.cards(scoped=True)
        self.assertEqual([row['key'] for row in cards['due_today']['items']], [public.work_item.key])
        self.assertEqual(cards['due_today']['items'][0]['url'], self.entry(public)['url'])
        self.assertEqual(cards['due_today']['items'][0]['due'], self.today.isoformat())
        self.assertCountEqual([row['title'] for row in cards['my_tasks']['items']],
                              [public.title, 'Wczorajsze zadanie'])
        self.assertEqual([(row['label'], row['count']) for row in cards['space_load']['metrics']],
                         [(self.space.name, 3)])
        series = cards['weekly_flow']['series']
        self.assertEqual(len(series), 7)
        self.assertEqual(sum(row['created'] for row in series), 4)
        self.assertEqual(sum(row['closed'] for row in series), 1)
        self.assertEqual((series[-1]['created'], series[-1]['closed']), (4, 1))

    def test_work_time_counts_only_elapsed_minutes_in_the_visible_week(self):
        DashboardGadget.objects.create(dashboard=self.dashboard, kind='work_time')
        visible = self.task('Bieżąca praca')
        closed = self.task('Zakończona praca', status='closed')
        private = self.task('Prywatna praca', visibility='private', private_owner=self.owner)
        now = timezone.now()
        start = timezone.make_aware(datetime.combine(self.today - timedelta(days=6), time.min))
        logs = [
            (visible, start - timedelta(minutes=45), start + timedelta(minutes=25)),
            (visible, start - timedelta(days=1, minutes=45), start - timedelta(days=1)),
            (closed, now - timedelta(minutes=35), now + timedelta(minutes=45)),
            (private, now - timedelta(hours=5), now),
        ]
        SpaceTaskWorkLog.objects.bulk_create([
            SpaceTaskWorkLog(task=task, author=self.owner, started_at=started, ended_at=ended, description='Praca testowa')
            for task, started, ended in logs
        ])

        card = self.cards(scoped=True)['work_time']
        self.assertEqual(card['unit'], 'min')
        self.assertEqual([(row['label'], row['count']) for row in card['metrics']], [(self.space.name, 60)])

    def test_filter_scope_and_explicit_private_source_do_not_fall_back(self):
        public = self.task('Wysoki priorytet', 1, priority='high')
        self.task('Poza zapisanym filtrem', 1, priority='low')
        self.task('Prywatne zaległe zadanie', -1, space=self.private, priority='high')
        saved_filter = SavedTaskFilter.objects.create(owner=self.owner, created_by=self.owner, workplace=self.workspace,
                                                     name='Nazwa zapisanego filtra', query='priority = high', visibility='workspace')
        self.dashboard.data_scope = 'filter'
        self.dashboard.scope_filter = saved_filter
        self.dashboard.save(update_fields=['data_scope', 'scope_filter'])
        self.overdue.space = self.private
        self.overdue.save(update_fields=['space'])
        DashboardGadget.objects.create(dashboard=self.dashboard, kind='space_load')
        DashboardGadget.objects.create(dashboard=self.dashboard, kind='weekly_flow')

        cards = self.cards()
        self.assertEqual(cards['upcoming']['items'], [self.entry(public)])
        self.assertTrue(cards['overdue']['unavailable'])
        self.assertEqual(sum(row['count'] for row in cards['space_load']['metrics']), 1)
        saved_filter.visibility = 'private'
        saved_filter.save(update_fields=['visibility'])
        for card in self.cards().values():
            self.assertTrue(card['unavailable'])
            for field in ('items', 'priorities', 'metrics', 'series', 'caption'):
                self.assertNotIn(field, card)
        response = self.client.get(self.path())
        self.assertContains(response, 'Nie masz dostępu do źródła danych tego gadżetu.')
        for private_text in (self.private.name, saved_filter.name, public.title):
            self.assertNotContains(response, private_text)

        self.upcoming.space = self.space
        self.upcoming.save(update_fields=['space'])
        override = self.cards()['upcoming']
        self.assertFalse(override['unavailable'])
        self.assertCountEqual([row['title'] for row in override['items']], [public.title, 'Poza zapisanym filtrem'])

    def test_disabled_spaces_module_hides_new_widget_data(self):
        task = self.task('Zadanie wyłączonego modułu', 1)
        self.workspace.disabled_modules = ['spaces']
        self.workspace.save(update_fields=['disabled_modules'])

        for card in self.cards().values():
            self.assertTrue(card['unavailable'])
            for field in ('items', 'priorities', 'caption'):
                self.assertNotIn(field, card)
        response = self.client.get(self.path())
        self.assertContains(response, 'Nie masz dostępu do źródła danych tego gadżetu.', count=3)
        self.assertNotContains(response, task.title)
